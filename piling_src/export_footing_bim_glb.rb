# encoding: UTF-8
# export_footing_bim_glb.rb
# Exports authentic multi-layer & multi-step 3D BIM geometry from PYNN12-STR-BIM-ALL-v02.skp
# into binary glTF 2.0 (footing_bim.glb) + rich BOQ/Step metadata (footing_bim_metadata.json),
# 100% aligned with sheetpile_cad_exact.json origin [17.9601, 3.1, 0.0] (Three.js Y-up).

require 'json'
require 'fileutils'

module PynnFootingBimExporter
  CENTER_X_M = 17.9601
  CENTER_Y_M = 3.1000
  CENTER_Z_M = 0.0000
  INCH_TO_M  = 0.0254

  def self.run!
    t0 = Time.now
    m = Sketchup.active_model
    raise 'No active SketchUp model' unless m

    # Semantic mesh buckets: node_name => { verts_map: {}, positions: [], colors: [], indices: [] }
    buckets = {}
    get_bucket = lambda do |node_name|
      buckets[node_name] ||= {
        vmap: {},
        pos: [],
        col: [],
        idx: [],
        min: [Float::INFINITY, Float::INFINITY, Float::INFINITY],
        max: [-Float::INFINITY, -Float::INFINITY, -Float::INFINITY]
      }
    end

    # Add triangles from a Sketchup::Face into a named bucket (splitting into chunks <60000 verts automatically at pack time)
    add_face = lambda do |bkt, face, tr, inherited_mat, opts|
      z_min_m = opts[:z_min_m]
      z_max_m = opts[:z_max_m]
      min_area_m2 = opts[:min_area_m2] || 0.0

      mat = face.material || face.back_material || inherited_mat
      rgba = if mat && mat.color
               c = mat.color
               [c.red, c.green, c.blue, 255]
             else
               opts[:default_rgba] || [200, 204, 210, 255]
             end

      pm = face.mesh(0)
      n_polys = pm.count_polygons
      return if n_polys == 0

      # Pre-transform points to SketchUp meters -> Three.js Y-up
      n_pts = pm.count_points
      t_pts = Array.new(n_pts + 1)
      all_above = z_max_m ? true : false
      all_below = z_min_m ? true : false

      (1..n_pts).each do |pi|
        pt = pm.point_at(pi).transform(tr)
        xm = pt.x.to_f * INCH_TO_M
        ym = pt.y.to_f * INCH_TO_M
        zm = pt.z.to_f * INCH_TO_M
        all_above = false if z_max_m && zm <= z_max_m
        all_below = false if z_min_m && zm >= z_min_m

        # Clamp vertical tails cleanly if straddling z_min_m / z_max_m
        zm_clamped = zm
        zm_clamped = z_max_m if z_max_m && zm_clamped > z_max_m
        zm_clamped = z_min_m if z_min_m && zm_clamped < z_min_m

        tx = (xm - CENTER_X_M).round(4)
        ty = (zm_clamped - CENTER_Z_M).round(4)
        tz = (-(ym - CENTER_Y_M)).round(4)
        t_pts[pi] = [tx, ty, tz]
      end
      return if (z_max_m && all_above) || (z_min_m && all_below)

      # Ensure outward winding under negative-determinant mirrored transforms
      det_neg = (tr.xaxis.cross(tr.yaxis).dot(tr.zaxis) < 0.0)

      (1..n_polys).each do |poly_i|
        poly = pm.polygon_at(poly_i)
        i1 = poly[0].abs
        i2 = poly[1].abs
        i3 = poly[2].abs
        p1 = t_pts[i1]
        p2 = t_pts[i2]
        p3 = t_pts[i3]
        next unless p1 && p2 && p3

        if det_neg
          p2, p3 = p3, p2
        end

        # Fast degenerate & area check
        ax = p2[0] - p1[0]; ay = p2[1] - p1[1]; az = p2[2] - p1[2]
        bx = p3[0] - p1[0]; by = p3[1] - p1[1]; bz = p3[2] - p1[2]
        cx = ay * bz - az * by
        cy = az * bx - ax * bz
        cz = ax * by - ay * bx
        area2 = Math.sqrt(cx * cx + cy * cy + cz * cz)
        next if area2 < 1e-7
        next if min_area_m2 > 0.0 && (0.5 * area2) < min_area_m2

        [p1, p2, p3].each do |v|
          key = "#{v[0]}_#{v[1]}_#{v[2]}_#{rgba[0]}_#{rgba[1]}_#{rgba[2]}"
          vi = bkt[:vmap][key]
          unless vi
            vi = bkt[:pos].size / 3
            bkt[:vmap][key] = vi
            bkt[:pos].push(v[0], v[1], v[2])
            bkt[:col].push(rgba[0], rgba[1], rgba[2], rgba[3])
            bkt[:min][0] = v[0] if v[0] < bkt[:min][0]
            bkt[:min][1] = v[1] if v[1] < bkt[:min][1]
            bkt[:min][2] = v[2] if v[2] < bkt[:min][2]
            bkt[:max][0] = v[0] if v[0] > bkt[:max][0]
            bkt[:max][1] = v[1] if v[1] > bkt[:max][1]
            bkt[:max][2] = v[2] if v[2] > bkt[:max][2]
          end
          bkt[:idx] << vi
        end
      end
    end

    collect_into = lambda do |node_name, root_ent, parent_tr, opts = {}|
      return unless root_ent
      bkt = get_bucket.call(node_name)
      filter_layers = opts[:only_layers]
      skip_layers   = opts[:skip_layers]

      walk = lambda do |ent, tr, inh_mat|
        if ent.is_a?(Sketchup::Group) || ent.is_a?(Sketchup::ComponentInstance)
          ln = ent.layer ? ent.layer.name : 'Layer0'
          return if skip_layers && skip_layers.include?(ln)
          mat = ent.material || inh_mat
          sub_tr = tr * ent.transformation
          ents = ent.is_a?(Sketchup::Group) ? ent.entities : ent.definition.entities
          ents.each do |ch|
            if ch.is_a?(Sketchup::Face)
              fln = ch.layer ? ch.layer.name : 'Layer0'
              eff_ln = (fln != 'Layer0') ? fln : ln
              next if skip_layers && skip_layers.include?(eff_ln)
              next if filter_layers && !filter_layers.include?(eff_ln) && !filter_layers.include?(ln)
              add_face.call(bkt, ch, sub_tr, mat, opts)
            elsif ch.is_a?(Sketchup::Group) || ch.is_a?(Sketchup::ComponentInstance)
              walk.call(ch, sub_tr, mat)
            end
          end
        elsif ent.is_a?(Sketchup::Face)
          add_face.call(bkt, ent, tr, inh_mat, opts)
        end
      end

      walk.call(root_ent, parent_tr, nil)
    end

    id_tr = Geom::Transformation.new

    # Helper to find top-level entity by exact or regex name
    find_top = lambda do |pattern|
      if pattern.is_a?(Regexp)
        m.entities.find { |e| e.respond_to?(:name) && e.name =~ pattern }
      else
        m.entities.find { |e| e.respond_to?(:name) && e.name == pattern }
      end
    end

    # =========================================================================
    # 1. CANONICAL 21 FOOTINGS MAP (16 Outside + 5 Inside Sheet Pile Pit)
    # =========================================================================
    footing_specs = [
      # Outside - North Grid A (6)
      { id: 'F3_2A',  zone: 'north', mark: 'F3:C3',        grid: '2-A',    conc_match: /^F3:C3 \(2-A\)/,       rebar_match: /F3:C3 \(2-A\)/,       lean_match: /^LEAN_F3:C3 \(2-A\)/,       fw_match: /^FW_F3:C3 \(2-A\)/,       ped_conc: nil,                ped_rebar: /\(2-A\)/,   piles: 3,  top: -0.40, bot: -1.30, pco: -1.225, conc_m3: 2.36, rebar_kg: 177.6, lean_m2: 3.15, fw_m2: 6.48, dim: '3-Pile Δ · H=0.90m' },
      { id: 'F6_3A',  zone: 'north', mark: 'F6:C2',        grid: '3-A',    conc_match: /^F6:C2 \(3-A\)/,       rebar_match: /F6:C2 \(3-A\)/,       lean_match: /^LEAN_F6:C2 \(3-A\)/,       fw_match: /^FW_F6:C2 \(3-A\)/,       ped_conc: nil,                ped_rebar: /\(3-A\)/,   piles: 6,  top: -0.40, bot: -1.60, pco: -1.525, conc_m3: 7.68, rebar_kg: 507.0, lean_m2: 7.48, fw_m2: 12.48, dim: '2.00×3.20×1.20m' },
      { id: 'F5_5A',  zone: 'north', mark: 'F5:C3',        grid: '5-A',    conc_match: /^F5:C3 \(5-A\)/,       rebar_match: /F5:C3 \(5-A\)/,       lean_match: /^LEAN_F5:C3 \(5-A\)/,       fw_match: /^FW_F5:C3 \(5-A\)/,       ped_conc: /PED_C3 \(5-A\)/,   ped_rebar: /\(5-A\)/,   piles: 5,  top: -0.90, bot: -1.80, pco: -1.725, conc_m3: 5.62, rebar_kg: 439.5, lean_m2: 7.29, fw_m2: 9.00, dim: '2.50×2.50×0.90m' },
      { id: 'F6_6A',  zone: 'north', mark: 'F6:C3',        grid: '6-A',    conc_match: /^F6:C3 \(6-A\)/,       rebar_match: /F6:C3 \(6-A\)/,       lean_match: /^LEAN_F6:C3 \(6-A\)/,       fw_match: /^FW_F6:C3 \(6-A\)/,       ped_conc: /PED_C3 \(6-A\)/,   ped_rebar: /\(6-A\)/,   piles: 6,  top: -0.90, bot: -2.10, pco: -2.025, conc_m3: 7.68, rebar_kg: 507.0, lean_m2: 7.48, fw_m2: 12.48, dim: '2.00×3.20×1.20m' },
      { id: 'F6_7A',  zone: 'north', mark: 'F6:C3A',       grid: '7-A',    conc_match: /^F6:C3A \(7-A\)/,      rebar_match: /F6:C3A \(7-A\)/,      lean_match: /^LEAN_F6:C3A \(7-A\)/,      fw_match: /^FW_F6:C3A \(7-A\)/,      ped_conc: nil,                ped_rebar: /\(7-A\)/,   piles: 6,  top: -0.40, bot: -1.60, pco: -1.525, conc_m3: 7.68, rebar_kg: 507.0, lean_m2: 7.48, fw_m2: 12.48, dim: '2.00×3.20×1.20m' },
      { id: 'F3_9A',  zone: 'north', mark: 'F3:C3B',       grid: '9-A',    conc_match: /^F3:C3B \(9-A\)/,      rebar_match: /F3:C3B \(9-A\)/,      lean_match: /^LEAN_F3:C3B \(9-A\)/,      fw_match: /^FW_F3:C3B \(9-A\)/,      ped_conc: nil,                ped_rebar: /\(9-A\)/,   piles: 3,  top: -0.40, bot: -1.30, pco: -1.225, conc_m3: 2.36, rebar_kg: 177.6, lean_m2: 3.15, fw_m2: 6.48, dim: '3-Pile Δ · H=0.90m' },
      # Outside - West Grid 1-3 (4)
      { id: 'F6_1BC', zone: 'west',  mark: 'F6:C4',        grid: '1-B/C',  conc_match: /^F6:C4 \(1-B\/C\)/,    rebar_match: /F6:C4 \(1-B\/C\)/,    lean_match: /^LEAN_F6:C4 \(1-B\/C\)/,    fw_match: /^FW_F6:C4 \(1-B\/C\)/,    ped_conc: /PED_C4 \(1-B\/C\)/,ped_rebar: /\(1-B\/C\)/,piles: 6,  top: -0.70, bot: -1.90, pco: -1.825, conc_m3: 7.68, rebar_kg: 507.0, lean_m2: 7.48, fw_m2: 12.48, dim: '2.00×3.20×1.20m' },
      { id: 'F2_1D',  zone: 'west',  mark: 'F2:C1C',       grid: '1-D',    conc_match: /^F2:C1C \(1-D\/E\)/,   rebar_match: /F2:C1C \(1-D\/E\)/,   lean_match: /^LEAN_F2:C1C \(1-D\/E\)/,   fw_match: /^FW_F2:C1C \(1-D\/E\)/,   ped_conc: /PED_C1C \(1-D\)/,  ped_rebar: /\(1-D\)/,   piles: 2,  top: -0.70, bot: -1.50, pco: -1.425, conc_m3: 1.44, rebar_kg: 112.2, lean_m2: 2.42, fw_m2: 4.64, dim: '2.00×0.90×0.80m' },
      { id: 'F1_3B',  zone: 'west',  mark: 'F1',           grid: '3-B',    conc_match: /^F1 \(3-B\)/,          rebar_match: /F1:C1 \(3-B\)/,       lean_match: /^LEAN_F1 \(3-B\)/,          fw_match: /^FW_F1 \(3-B\)/,          ped_conc: nil,                ped_rebar: nil,         piles: 1,  top:  0.00, bot: -0.70, pco: -0.625, conc_m3: 0.45, rebar_kg: 52.8,  lean_m2: 1.00, fw_m2: 2.24, dim: '0.80×0.80×0.70m' },
      { id: 'F1_3D',  zone: 'west',  mark: 'F1',           grid: '3-D',    conc_match: /^F1 \(3-D\)/,          rebar_match: /F1:C1 \(3-D\)/,       lean_match: /^LEAN_F1 \(3-D\)/,          fw_match: /^FW_F1 \(3-D\)/,          ped_conc: nil,                ped_rebar: nil,         piles: 1,  top:  0.00, bot: -0.70, pco: -0.625, conc_m3: 0.45, rebar_kg: 52.8,  lean_m2: 1.00, fw_m2: 2.24, dim: '0.80×0.80×0.70m' },
      # Outside - East Grid 8-10 (4)
      { id: 'F6A_8BC',zone: 'east',  mark: 'F6A:C1A:C3',   grid: '8-B/C',  conc_match: /^F6A:C1A:C3/,          rebar_match: /F6A:C1A:C3/,          lean_match: /^LEAN_F6A:C1A:C3/,          fw_match: /^FW_F6A:C1A:C3/,          ped_conc: nil,                ped_rebar: /\(8-[BC]\)/,piles: 6,  top: -0.25, bot: -1.45, pco: -1.375, conc_m3: 7.80, rebar_kg: 662.5, lean_m2: 7.59, fw_m2: 12.60, dim: '2.00×3.25×1.20m' },
      { id: 'F3_10C', zone: 'east',  mark: 'F3:C3B',       grid: '10-C',   conc_match: /^F3:C3B \(10-C\)/,     rebar_match: /F3:C3B \(10-C\)/,     lean_match: /^LEAN_F3:C3B \(10-C\)/,     fw_match: /^FW_F3:C3B \(10-C\)/,     ped_conc: nil,                ped_rebar: /\(10-C\)/,  piles: 3,  top: -0.40, bot: -1.30, pco: -1.225, conc_m3: 2.36, rebar_kg: 177.6, lean_m2: 3.15, fw_m2: 6.48, dim: '3-Pile Δ · H=0.90m' },
      { id: 'F2_8E',  zone: 'east',  mark: 'F2:C1',        grid: '8-E',    conc_match: /^F2:C1 \(8-E\)/,       rebar_match: /F2:C1 \(8-E\)/,       lean_match: /^LEAN_F2:C1 \(8-E\)/,       fw_match: /^FW_F2:C1 \(8-E\)/,       ped_conc: /PED_C1 \(8-E\)/,   ped_rebar: /\(8-E\)/,   piles: 2,  top: -0.90, bot: -1.70, pco: -1.625, conc_m3: 1.28, rebar_kg: 109.9, lean_m2: 2.20, fw_m2: 4.48, dim: '2.00×0.80×0.80m' },
      { id: 'F2_10E', zone: 'east',  mark: 'F2:C1B',       grid: '10-E',   conc_match: /^F2:C1B \(10-E\)/,     rebar_match: /F2:C1B \(10-E\)/,     lean_match: /^LEAN_F2:C1B \(10-E\)/,     fw_match: /^FW_F2:C1B \(10-E\)/,     ped_conc: /PED_C1B \(10-E\)/, ped_rebar: /\(10-E\)/,  piles: 2,  top: -0.90, bot: -1.70, pco: -1.625, conc_m3: 1.28, rebar_kg: 109.9, lean_m2: 2.20, fw_m2: 4.48, dim: '2.00×0.80×0.80m' },
      # Outside - WWTP Slabs (2)
      { id: 'WWT_1',  zone: 'wwtp',  mark: 'WWT 1',        grid: '4–6/A–B',conc_match: /^WWT 1 /,              rebar_top: /ตะกร้าเหล็กพื้น WWT1/,   lean_match: /^LEAN_WWT 1 /,              fw_wwt: /^FW_WWT 1 /,                ped_conc: nil,                ped_rebar: nil,         piles: 90, top: -2.95, bot: -3.20, pco: -3.150, conc_m3: 9.58, rebar_kg: 708.7, lean_m2: 41.07,fw_m2: 7.23, dim: '10.95×3.50×0.25m' },
      { id: 'WWT_2',  zone: 'wwtp',  mark: 'WWT 2',        grid: '6–7/A–B',conc_match: /^WWT 2 /,              rebar_top: /ตะกร้าเหล็กพื้น WWT2/,   lean_match: /^LEAN_WWT 2 /,              fw_wwt: /^FW_WWT 2 /,                ped_conc: nil,                ped_rebar: nil,         piles: 25, top: -2.90, bot: -3.10, pco: -3.050, conc_m3: 1.25, rebar_kg: 116.6, lean_m2: 7.29, fw_m2: 2.00, dim: '2.50×2.50×0.20m' },
      # Inside Sheet Pile Pit - 5 Primary Footings (linked to Pit Steps 2-5!)
      { id: 'F20A',   zone: 'pit',   mark: 'F20A: CORE 1A',grid: '4–5/B–E',conc_match: /^F20A:CORE 1A/,        rebar_match: /F20A:CORE 1A/,        pit_step: 'STEP3',                       pit_fw_prefix: /^F20A_/,             ped_conc: /PED_C3A \(4-B\)/,  ped_rebar: /\(4-B\)/,   piles: 20, top: -1.70, bot: -2.70, pco: -2.625, conc_m3: 35.88,rebar_kg: 2274.7,lean_m2: 66.62,fw_m2: 24.20,dim: '5.20×6.90×1.00m (Step 3)' },
      { id: 'F1C0_B', zone: 'pit',   mark: 'F1:C0 (บน)',   grid: '6–7/B',  conc_match: /^F1:C0 \(6-7\/B\)/,    rebar_match: /F1:C0 \(6-7\/B\)/,    pit_step: 'STEP3',                       pit_fw_prefix: /^F1C0_B_/,           ped_conc: /PED_C0 \(6-7\/B\)/,ped_rebar: /\(6-7\/B\)/,piles: 1,  top: -2.75, bot: -3.45, pco: -3.250, conc_m3: 0.45, rebar_kg: 52.8,  lean_m2: 1.00, fw_m2: 2.24, dim: '0.80×0.80×0.70m (Step 3)' },
      { id: 'F1C0_C', zone: 'pit',   mark: 'F1:C0 (กลาง)', grid: '6–7/C',  conc_match: /^F1:C0 \(6-7\/C\)/,    rebar_match: /F1:C0 \(6-7\/C\)/,    pit_step: 'STEP3',                       pit_fw_prefix: /^F1C0_C_/,           ped_conc: /PED_C0 \(6-7\/C\)/,ped_rebar: /\(6-7\/C\)/,piles: 1,  top: -2.75, bot: -3.45, pco: -3.250, conc_m3: 0.45, rebar_kg: 52.8,  lean_m2: 1.00, fw_m2: 2.24, dim: '0.80×0.80×0.70m (Step 3)' },
      { id: 'F1C0_E', zone: 'pit',   mark: 'F1:C0 (ล่าง)', grid: '6–7/E',  conc_match: /^F1:C0 \(6-7\/E\)/,    rebar_match: /F1:C0 \(6-7\/E\)/,    pit_step: 'STEP3',                       pit_fw_prefix: /^F1C0_E_/,           ped_conc: /PED_C0 \(6-7\/E\)/,ped_rebar: /\(6-7\/E\)/,piles: 1,  top: -2.75, bot: -3.45, pco: -3.250, conc_m3: 0.45, rebar_kg: 52.8,  lean_m2: 1.00, fw_m2: 2.24, dim: '0.80×0.80×0.70m (Step 3)' },
      { id: 'F18A',   zone: 'pit',   mark: 'F18A: CORE 2A',grid: '5–6/B–E',conc_match: /^F18A:CORE 2A/,        rebar_match: /F18A:CORE 2A/,        pit_step: 'STEP4_5',                     pit_fw_s2: true,                     ped_conc: nil,                ped_rebar: nil,         piles: 18, top: -2.20, bot: -3.60, pco: -3.525, conc_m3: 51.41,rebar_kg: 3692.9,lean_m2: 103.39,fw_m2: 34.16,dim: '5.40×6.80×1.40m (2 Lifts: -2.50/-2.20)' }
    ]

    ftg_grp   = find_top.call('07_Concrete_Footings_CAD_Synced_21pcs')
    lean_grp  = find_top.call('15_Footing_Lean_Outside_16pcs')
    fw_pb4    = find_top.call('15_Footing_Formwork_PB4_2Size_120x240_120x120_Miter45')
    fw_wwt    = find_top.call('15_Footing_Formwork_WWTP_2pcs')
    ped_c_grp = find_top.call('12_Concrete_Pedestals_STR011')
    ped_r_grp = find_top.call('12_Rebar_Pedestals_STR011_17Cages')
    pit_fw    = find_top.call('16_PIT_4Stage_Formwork_Sequence_PB4')
    pour1_grp = find_top.call('15_Phased_Pour1_SiteExact_VertF18A_BrickF1C0_SW1')
    pit_conc  = find_top.call('16_PIT_STEP_SolidConcrete_Phased')
    pit_lean  = find_top.call('16_PIT_STEP_Soil_And_Lean_Opaque')
    pit_piles = find_top.call('16_PIT_STEP_Piles_And_ACI_Dowels')

    s1_fw = pit_fw ? pit_fw.entities.find { |e| e.respond_to?(:name) && e.name == 'Stage1_F20A_and_3xF1C0_Formwork' } : nil
    s2_fw = pit_fw ? pit_fw.entities.find { |e| e.respond_to?(:name) && e.name == 'Stage2_F18A_Vert_Formwork' } : nil

    footings_meta = []

    footing_specs.each_with_index do |sp, idx|
      fid = sp[:id]

      # 1) Concrete mesh (Note: for F18A in pit, we export BOTH Lift 1 (-3.60..-2.50) and Lift 2 (-2.50..-2.20) AND full box reference)
      c_ent = ftg_grp.entities.find { |e| e.respond_to?(:name) && e.name =~ sp[:conc_match] }
      bb_m = nil
      if c_ent
        tr_c = ftg_grp.transformation * c_ent.transformation
        bb = Geom::BoundingBox.new
        c_ents = c_ent.is_a?(Sketchup::Group) ? c_ent.entities : c_ent.definition.entities
        c_ents.grep(Sketchup::Face).each { |f| f.vertices.each { |v| bb.add(v.position.transform(tr_c)) } }
        cx_m = ((bb.min.x + bb.max.x) * 0.5 * INCH_TO_M).round(3)
        cy_m = ((bb.min.y + bb.max.y) * 0.5 * INCH_TO_M).round(3)
        cz_m = ((bb.min.z + bb.max.z) * 0.5 * INCH_TO_M).round(3)
        bb_m = {
          skp_center: [cx_m, cy_m, cz_m],
          three_center: [(cx_m - CENTER_X_M).round(3), cz_m.round(3), (-(cy_m - CENTER_Y_M)).round(3)],
          min_m: [(bb.min.x * INCH_TO_M).round(3), (bb.min.y * INCH_TO_M).round(3), (bb.min.z * INCH_TO_M).round(3)],
          max_m: [(bb.max.x * INCH_TO_M).round(3), (bb.max.y * INCH_TO_M).round(3), (bb.max.z * INCH_TO_M).round(3)]
        }
        if fid == 'F18A'
          # Split F18A into Pour 1 (-3.60 to -2.50) and Pour 2 Cap 30cm (-2.50 to -2.20)
          p1_f18 = pour1_grp ? pour1_grp.entities.find { |e| e.respond_to?(:name) && e.name =~ /F18A_Pour1_Concrete/ } : nil
          p2_f18 = pit_conc ? pit_conc.entities.find { |e| e.respond_to?(:name) && e.name =~ /Conc_S5_F18A_Cap30cm/ } : nil
          if p1_f18
            collect_into.call("FTG_CONC_F18A_LIFT1", p1_f18, pour1_grp.transformation)
          else
            collect_into.call("FTG_CONC_F18A_LIFT1", c_ent, ftg_grp.transformation, z_max_m: -2.50)
          end
          if p2_f18
            collect_into.call("FTG_CONC_F18A_LIFT2", p2_f18, pit_conc.transformation)
          else
            collect_into.call("FTG_CONC_F18A_LIFT2", c_ent, ftg_grp.transformation, z_min_m: -2.50)
          end
        else
          collect_into.call("FTG_CONC_#{fid}", c_ent, ftg_grp.transformation)
        end
      end

      # Optional Pedestal Concrete attached to this footing
      if sp[:ped_conc] && ped_c_grp
        pc_ent = ped_c_grp.entities.find { |e| e.respond_to?(:name) && e.name =~ sp[:ped_conc] }
        collect_into.call("FTG_PED_CONC_#{fid}", pc_ent, ped_c_grp.transformation) if pc_ent
      end

      # 2) Lean Concrete mesh (outside 16 footings have dedicated LEAN_*)
      if sp[:lean_match] && lean_grp
        l_ent = lean_grp.entities.find { |e| e.respond_to?(:name) && e.name =~ sp[:lean_match] }
        collect_into.call("FTG_LEAN_#{fid}", l_ent, lean_grp.transformation) if l_ent
      end

      # 3) Rebar Cage mesh (+ starter pedestal rebar clipped cleanly at Z <= +0.55m, min_area filter skips tiny 1mm endcaps)
      if sp[:rebar_match]
        r_ent = ftg_grp.entities.find { |e| e.respond_to?(:name) && e.name =~ /ตะกร้าเหล็ก/ && e.name =~ sp[:rebar_match] }
        collect_into.call("FTG_REBAR_#{fid}", r_ent, ftg_grp.transformation, min_area_m2: 0.00008) if r_ent
      elsif sp[:rebar_top]
        rt_ent = find_top.call(sp[:rebar_top])
        collect_into.call("FTG_REBAR_#{fid}", rt_ent, id_tr, min_area_m2: 0.00008) if rt_ent
      end
      if sp[:ped_rebar] && ped_r_grp
        ped_r_grp.entities.each do |pr|
          next unless pr.respond_to?(:name) && pr.name =~ sp[:ped_rebar]
          collect_into.call("FTG_REBAR_#{fid}", pr, ped_r_grp.transformation, z_max_m: 0.55, min_area_m2: 0.00008)
        end
      end

      # 4) Formwork mesh (Plywood + SHS Steel Frame combined with exact vertex colors!)
      if sp[:fw_match] && fw_pb4
        fw_ent = fw_pb4.entities.find { |e| e.respond_to?(:name) && e.name =~ sp[:fw_match] }
        collect_into.call("FTG_FORM_#{fid}", fw_ent, fw_pb4.transformation, min_area_m2: 0.00015) if fw_ent
      elsif sp[:fw_wwt] && fw_wwt
        fww_ent = fw_wwt.entities.find { |e| e.respond_to?(:name) && e.name =~ sp[:fw_wwt] }
        collect_into.call("FTG_FORM_#{fid}", fww_ent, fw_wwt.transformation) if fww_ent
      elsif sp[:pit_fw_prefix] && s1_fw
        s1_tr = pit_fw.transformation * s1_fw.transformation
        s1_fw.entities.each do |pnl|
          next unless pnl.respond_to?(:name) && pnl.name =~ sp[:pit_fw_prefix]
          collect_into.call("FTG_FORM_#{fid}", pnl, s1_tr, min_area_m2: 0.00015)
        end
      elsif sp[:pit_fw_s2] && s2_fw
        collect_into.call("FTG_FORM_F18A", s2_fw, pit_fw.transformation, min_area_m2: 0.00015)
        # Also include Stop-End SHS 4x4 for F18A Lift 2
        s2b = pit_fw.entities.find { |e| e.respond_to?(:name) && e.name =~ /Stage2B_F18A_Top30cm/ }
        collect_into.call("FTG_FORM_F18A_CAP30", s2b, pit_fw.transformation) if s2b
      end

      footings_meta << {
        id: fid,
        no: idx + 1,
        zone: sp[:zone],
        mark: sp[:mark],
        grid: sp[:grid],
        piles_count: sp[:piles],
        levels: { top: sp[:top], bot: sp[:bot], pco: sp[:pco] },
        dim_note: sp[:dim],
        boq: {
          lean_m2: sp[:lean_m2],
          rebar_kg: sp[:rebar_kg],
          formwork_m2: sp[:fw_m2],
          concrete_m3: sp[:conc_m3]
        },
        pit_step: sp[:pit_step],
        coords: bb_m
      }
    end

    # =========================================================================
    # 2. MULTI-STEP SHEET PILE PIT SEQUENCE MESHES (STEPS 1 -> 8)
    # =========================================================================
    # Step 1 & 2: Pit Soil Floor, 20cm Monolithic Pit Lean (split West Case B / East Case A or full), Uncut/Cut Piles, ACI Dowels
    if pit_lean
      soil_ex = pit_lean.entities.find { |e| e.respond_to?(:name) && e.name =~ /Soil_Excavated/ }
      lean_20 = pit_lean.entities.find { |e| e.respond_to?(:name) && e.name =~ /FullPit_LeanConcrete_20cm/ }
      sw1_sand = pit_lean.entities.find { |e| e.respond_to?(:name) && e.name =~ /SW1_SandCushion/ }
      sw1_lean = pit_lean.entities.find { |e| e.respond_to?(:name) && e.name =~ /SW1_Lean5cm/ }
      collect_into.call('PIT_SOIL_FLOOR', soil_ex, pit_lean.transformation) if soil_ex
      collect_into.call('PIT_S2_LEAN20', lean_20, pit_lean.transformation) if lean_20
      collect_into.call('PIT_S4_SW1_LEAN', sw1_sand, pit_lean.transformation) if sw1_sand
      collect_into.call('PIT_S4_SW1_LEAN', sw1_lean, pit_lean.transformation) if sw1_lean
    end

    if pit_piles
      p_uncut = pit_piles.entities.find { |e| e.respond_to?(:name) && e.name =~ /STEP1_Uncut_Piles/ }
      p_cut   = pit_piles.entities.find { |e| e.respond_to?(:name) && e.name =~ /STEP2_Cut_Piles/ }
      p_dowel = pit_piles.entities.find { |e| e.respond_to?(:name) && e.name =~ /STEP2_ACI_and_Crane_Dowels/ }
      collect_into.call('PIT_S1_PILES_UNCUT', p_uncut, pit_piles.transformation) if p_uncut
      collect_into.call('PIT_S2_PILES_CUT', p_cut, pit_piles.transformation) if p_cut
      collect_into.call('PIT_S2_DOWELS', p_dowel, pit_piles.transformation, min_area_m2: 0.0001) if p_dowel
    end

    # Step 4: SW1 Base Slab (-2.75 to -2.50) + CMU Brick Formwork + SW1 Outer Formwork + SW1 Rebar
    sw1_conc = find_top.call('12_WaterTank_WT01_02_Concrete_BaseSlab_SW1_250mm')
    collect_into.call('PIT_S4_SW1_CONC', sw1_conc, id_tr) if sw1_conc

    sw1_rebar = find_top.call(/ตะกร้าเหล็กพื้น SW1/)
    collect_into.call('PIT_S4_SW1_REBAR', sw1_rebar, id_tr, min_area_m2: 0.00008) if sw1_rebar

    if pour1_grp
      cmu_fw = pour1_grp.entities.find { |e| e.respond_to?(:name) && e.name =~ /FW_Pour1_CMU_BlockFormwork_7cm/ }
      collect_into.call('PIT_S4_SW1_FORM', cmu_fw, pour1_grp.transformation) if cmu_fw
    end
    if pit_fw
      sw1_fw = pit_fw.entities.find { |e| e.respond_to?(:name) && e.name =~ /Stage2_SW1_Unstripped/ }
      collect_into.call('PIT_S4_SW1_FORM', sw1_fw, pit_fw.transformation, min_area_m2: 0.00015) if sw1_fw

      # Step 5: Starter Wall (-2.00m) + PVC Waterstop 200mm + Starter Formwork
      ws_ent = pit_fw.entities.find { |e| e.respond_to?(:name) && e.name =~ /Stage3A_Waterstop_PVC200mm/ }
      st_conc = pit_fw.entities.find { |e| e.respond_to?(:name) && e.name =~ /Stage3A_PhasedConcrete_StarterWall/ }
      st_fw1 = pit_fw.entities.find { |e| e.respond_to?(:name) && e.name =~ /Stage3A_StarterWall_20cmSHS/ }
      st_fw2 = pit_fw.entities.find { |e| e.respond_to?(:name) && e.name =~ /Stage3A_WT_Inner120x240_OnSW1/ }
      collect_into.call('PIT_S5_WATERSTOP', ws_ent, pit_fw.transformation) if ws_ent
      collect_into.call('PIT_S5_STARTER_CONC', st_conc, pit_fw.transformation) if st_conc
      collect_into.call('PIT_S5_STARTER_FORM', st_fw1, pit_fw.transformation, min_area_m2: 0.00015) if st_fw1
      collect_into.call('PIT_S5_STARTER_FORM', st_fw2, pit_fw.transformation, min_area_m2: 0.00015) if st_fw2

      # Step 6: Sand Backfill (-1.75m) + 5cm Bracing Lean (-1.70m)
      s6_bf = pit_fw.entities.find { |e| e.respond_to?(:name) && e.name =~ /Stage3B_Sand_And_Lean5cm_EL-1\.70m/ }
      if s6_bf
        collect_into.call('PIT_S6_SAND', s6_bf, pit_fw.transformation, only_layers: ['16_PIT_S3B_SandBackfill_To_-1.75'])
        collect_into.call('PIT_S6_LEAN170', s6_bf, pit_fw.transformation, only_layers: ['16_PIT_S3B_Lean5cm_EL-1.70'])
      end

      # Step 7A & 7B Wall Formwork (from Stage3B_PostStrut_FullOneShot_From_EL-1.60 separated by layer!)
      s7_fw = pit_fw.entities.find { |e| e.respond_to?(:name) && e.name =~ /Stage3B_PostStrut_FullOneShot/ }
      if s7_fw
        collect_into.call('PIT_S7A_CORE1A_FORM', s7_fw, pit_fw.transformation, only_layers: ['16_PIT_S7A_FW_Core1A'], min_area_m2: 0.0002)
        collect_into.call('PIT_S7B_WALLS_FORM', s7_fw, pit_fw.transformation, only_layers: ['16_PIT_S7B_FW_Core2A', '16_PIT_S7C_FW_WT01_02'], min_area_m2: 0.0002)
      end
    end

    # Step 7A: CORE 1A Shear Wall Concrete & Rebar (clipped cleanly at Z <= +0.10m)
    core1a_grp = find_top.call('12_Concrete_ShearWall_Pedestal_F20A_CORE1A')
    if core1a_grp
      c1_conc = core1a_grp.entities.find { |e| e.respond_to?(:name) && e.name =~ /PED_CORE1A_ShearWall/ }
      c1_reb  = core1a_grp.entities.find { |e| e.respond_to?(:name) && e.name =~ /ตะกร้าเหล็กผนัง CORE 1A/ }
      collect_into.call('PIT_S7A_CORE1A_CONC', c1_conc, core1a_grp.transformation) if c1_conc
      collect_into.call('PIT_S7A_CORE1A_REBAR', c1_reb, core1a_grp.transformation, z_max_m: 0.25, min_area_m2: 0.00018) if c1_reb
    end

    # Step 7B: CORE 2A Walls + WaterTank Walls W2 + PumpFloor Concrete & Rebar (clipped at Z <= +0.15m)
    core2a_grp = find_top.call('12_CORE2A_Revised_CraneClear_W1_and_SWExt')
    if core2a_grp
      c2_conc = core2a_grp.entities.find { |e| e.respond_to?(:name) && e.name =~ /01_Concrete_CORE2A/ }
      c2_reb  = core2a_grp.entities.find { |e| e.respond_to?(:name) && e.name =~ /03_Rebar_STRToolV2_CORE2A/ }
      collect_into.call('PIT_S7B_WALLS_CONC', c2_conc, core2a_grp.transformation) if c2_conc
      collect_into.call('PIT_S7B_WALLS_REBAR', c2_reb, core2a_grp.transformation, z_max_m: 0.25, min_area_m2: 0.00018) if c2_reb
    end
    w2_conc = find_top.call('12_WaterTank_WT01_02_Concrete_Walls_W2_STRv2')
    collect_into.call('PIT_S7B_WALLS_CONC', w2_conc, id_tr) if w2_conc
    sleeves = find_top.call('12_WaterTank_WT01_02_PipeSleeves_PVC135_Flashing')
    collect_into.call('PIT_S7B_WALLS_CONC', sleeves, id_tr, min_area_m2: 0.0002) if sleeves

    wt_reb = find_top.call('[WT-01_02] Underground Tank Structure')
    collect_into.call('PIT_S7B_WALLS_REBAR', wt_reb, id_tr, z_max_m: 0.15, min_area_m2: 0.00015) if wt_reb
    pf_reb = find_top.call(/12_Rebar_PumpFloor_150mm_CORE2A/)
    collect_into.call('PIT_S7B_WALLS_REBAR', pf_reb, id_tr, min_area_m2: 0.00012) if pf_reb

    # =========================================================================
    # 3. CONTEXT MESHES (Piles Outside, Ghost Sheet Pile, H-350 Bracing Struts)
    # =========================================================================
    piles_i40 = find_top.call('08_Piles_I40_93pcs_3Segments')
    if piles_i40
      piles_i40.entities.each do |pe|
        next unless pe.respond_to?(:name)
        next if pe.name =~ /F18A|F20A|F1C0/i
        collect_into.call('CTX_PILES_OUTSIDE', pe, piles_i40.transformation, z_min_m: -6.5, skip_layers: ['12_Pile_I40_Bottom'])
      end
    end
    piles_hex = find_top.call(/08_Piles_Hex150x6m_WWTP/)
    collect_into.call('CTX_PILES_WWTP', piles_hex, id_tr, z_min_m: -6.5) if piles_hex

    sp_ghost = find_top.call('01_SheetPile_Ghost_Translucent_PitScenes')
    collect_into.call('CTX_SHEETPILE_GHOST', sp_ghost, id_tr, min_area_m2: 0.0012) if sp_ghost

    bracing_ghost = find_top.call('16_PIT_Bracing_Ghost_Translucent_All')
    collect_into.call('CTX_BRACING_STRUTS', bracing_ghost, id_tr, min_area_m2: 0.0003) if bracing_ghost

    # =========================================================================
    # 4. PACK BINARY glTF 2.0 (.glb)
    # =========================================================================
    buffer_Views = []
    accessors    = []
    meshes       = []
    nodes        = []
    bin_chunks   = []
    byte_offset  = 0

    pad4 = lambda do |str, pad_byte|
      rem = str.bytesize % 4
      rem == 0 ? str : (str + (pad_byte * (4 - rem)))
    end

    total_tris_exported = 0
    total_verts_exported = 0

    buckets.each do |node_name, bkt|
      next if bkt[:idx].empty? || bkt[:pos].empty?
      n_verts = bkt[:pos].size / 3
      n_tris  = bkt[:idx].size / 3
      total_verts_exported += n_verts
      total_tris_exported  += n_tris

      pos_bin = bkt[:pos].pack('e*') # little-endian float32
      pos_bin = pad4.call(pos_bin, "\x00")
      pos_bv_idx = buffer_Views.size
      buffer_Views << { buffer: 0, byteOffset: byte_offset, byteLength: bkt[:pos].size * 4, target: 34962 }
      bin_chunks << pos_bin
      byte_offset += pos_bin.bytesize

      pos_acc_idx = accessors.size
      accessors << {
        bufferView: pos_bv_idx,
        byteOffset: 0,
        componentType: 5126, # FLOAT
        count: n_verts,
        type: 'VEC3',
        min: bkt[:min],
        max: bkt[:max]
      }

      col_bin = bkt[:col].pack('C*') # uint8 RGBA
      col_bin = pad4.call(col_bin, "\x00")
      col_bv_idx = buffer_Views.size
      buffer_Views << { buffer: 0, byteOffset: byte_offset, byteLength: bkt[:col].size, target: 34962 }
      bin_chunks << col_bin
      byte_offset += col_bin.bytesize

      col_acc_idx = accessors.size
      accessors << {
        bufferView: col_bv_idx,
        byteOffset: 0,
        componentType: 5121, # UNSIGNED_BYTE
        normalized: true,
        count: n_verts,
        type: 'VEC4'
      }

      use_u32 = n_verts > 65535
      idx_raw = use_u32 ? bkt[:idx].pack('V*') : bkt[:idx].pack('v*')
      idx_padded = pad4.call(idx_raw, "\x00")
      idx_bv_idx = buffer_Views.size
      buffer_Views << { buffer: 0, byteOffset: byte_offset, byteLength: idx_raw.bytesize, target: 34963 }
      bin_chunks << idx_padded
      byte_offset += idx_padded.bytesize

      idx_acc_idx = accessors.size
      accessors << {
        bufferView: idx_bv_idx,
        byteOffset: 0,
        componentType: use_u32 ? 5125 : 5123,
        count: bkt[:idx].size,
        type: 'SCALAR'
      }

      mesh_idx = meshes.size
      meshes << {
        name: node_name,
        primitives: [
          {
            attributes: { POSITION: pos_acc_idx, COLOR_0: col_acc_idx },
            indices: idx_acc_idx,
            material: 0,
            mode: 4
          }
        ]
      }
      nodes << { name: node_name, mesh: mesh_idx }
    end

    gltf_json_obj = {
      asset: { version: '2.0', generator: 'PYNN12 SketchUp BIM Exporter v2' },
      scene: 0,
      scenes: [{ name: '03B_WEB_Footing_4Layers', nodes: (0...nodes.size).to_a }],
      nodes: nodes,
      meshes: meshes,
      materials: [
        {
          name: 'VertexColorBIM',
          pbrMetallicRoughness: { baseColorFactor: [1.0, 1.0, 1.0, 1.0], metallicFactor: 0.08, roughnessFactor: 0.65 },
          doubleSided: true
        }
      ],
      accessors: accessors,
      bufferViews: buffer_Views,
      buffers: [{ byteLength: byte_offset }]
    }

    json_bytes = JSON.generate(gltf_json_obj).b
    json_padded = pad4.call(json_bytes, ' '.b)
    bin_full = bin_chunks.join.b
    bin_padded = pad4.call(bin_full, "\x00".b)

    total_len = 12 + 8 + json_padded.bytesize + 8 + bin_padded.bytesize
    header = [0x46546C67, 2, total_len].pack('V3')
    json_hdr = [json_padded.bytesize, 0x4E4F534A].pack('V2')
    bin_hdr  = [bin_padded.bytesize, 0x004E4942].pack('V2')
    glb_data = header + json_hdr + json_padded + bin_hdr + bin_padded

    app_dir = 'C:/Users/NiwatPC/OneDrive/เอกสาร/01_Site_Tools_AI/02_Web_Application_Development/applications/pynn-ekkamai-12'
    glb_paths = [
      File.join(app_dir, 'footing_bim.glb'),
      File.join(app_dir, 'public', 'footing_bim.glb')
    ]
    glb_paths.each do |gp|
      FileUtils.mkdir_p(File.dirname(gp))
      File.binwrite(gp, glb_data)
    end

    # =========================================================================
    # 5. WRITE RICH METADATA JSON (footing_bim_metadata.json)
    # =========================================================================
    pit_steps_meta = [
      {
        id: 'STEP1', step_no: 1, code: 'Step 1',
        title: 'ขุดดินในบ่อ Sheet Pile 2 ระดับ (Case B -2.90 / Case A -3.80 ม.)',
        short: '1. ขุดดิน -2.90/-3.80',
        el_note: 'EL -2.90 / -3.80 ม.',
        auto_from_sheetpile: true,
        boq: { lean_m2: 0, rebar_kg: 0, formwork_m2: 0, concrete_m3: 0 },
        subtasks: [
          { key: 'excavate', label: 'ขุดดิน 2 ระดับ 586.07 ลบ.ม. โผล่หัวเข็ม 41 ต้น' }
        ]
      },
      {
        id: 'STEP2', step_no: 2, code: 'Step 2',
        title: 'เทลีนก้นบ่อ 20 ซม. + สกัดตัดหัวเข็ม 41 ต้น + เสียบเหล็กเดือย ACI Dowels',
        short: '2. ลีน 20ซม.+ตัดเข็ม',
        el_note: 'EL -2.70 / -3.60 ม.',
        boq: { lean_m2: 170.01, lean_m3: 34.00, rebar_kg: 385.0, formwork_m2: 0, concrete_m3: 0 },
        subtasks: [
          { key: 'lean',   label: 'เทคอนกรีตลีนก้นบ่อหนา 20 ซม. (Case B 13.32 + Case A 20.68 = 34.0 ม³)' },
          { key: 'pilecut',label: 'สกัดตัดหัวเข็ม I-40 ในบ่อ 41 ต้น ถึงระดับ PCO (-2.625 / -3.525 ม.)' },
          { key: 'rebar',  label: 'เจาะเสียบเหล็กเดือยหัวเข็ม ACI & Tower Crane Dowels 41 ชุด' }
        ]
      },
      {
        id: 'STEP3', step_no: 3, code: 'Step 3 (Pour 1)',
        title: 'เทคอนกรีตชุดที่ 1: ฐานลิฟต์ F20A (CORE 1A) และฐาน F1:C0 × 3 ฐาน',
        short: '3. เท F20A & F1:C0×3',
        el_note: 'EL -2.70 → -1.70 ม.',
        linked_footings: ['F20A', 'F1C0_B', 'F1C0_C', 'F1C0_E'],
        boq: { lean_m2: 69.62, rebar_kg: 2433.1, formwork_m2: 30.92, concrete_m3: 37.23 },
        subtasks: [
          { key: 'rebar',    label: 'ผูกตะกร้าเหล็ก F20A (2,275 กก.) + F1:C0 ×3 (158 กก.) + เหล็กฝาก Core 1A' },
          { key: 'formwork', label: 'เข้าไม้แบบ PB4 ฐาน F20A และไม้แบบกังหัน F1:C0 × 3 ฐาน (30.9 ตร.ม.)' },
          { key: 'concrete', label: 'เทคอนกรีตโครงสร้าง F20A (35.88 ม³) + F1:C0 ×3 (1.35 ม³) รวม 37.23 ม³' }
        ]
      },
      {
        id: 'STEP4', step_no: 4, code: 'Step 4 (Pour 2)',
        title: 'เทคอนกรีตชุดที่ 2: ฐาน F18A Lift 1 (ลดระดับ -2.50) พร้อมพื้นถังน้ำ SW1',
        short: '4. เท F18A(L1) & SW1',
        el_note: 'EL -3.60 → -2.50 ม.',
        linked_footings: ['F18A'],
        boq: { lean_m2: 126.19, rebar_kg: 4232.9, formwork_m2: 42.80, concrete_m3: 46.09 },
        subtasks: [
          { key: 'lean',     label: 'ถมทรายบดอัด + เทลีน 5 ซม. ใต้พื้นถังน้ำ SW1 (EL -2.75 ม.)' },
          { key: 'rebar',    label: 'ผูกตะกร้าเหล็ก F18A (3,693 กก.) + ตะแกรงเหล็กพื้นถังน้ำ SW1 (540 กก.)' },
          { key: 'formwork', label: 'ก่ออิฐบล็อกแบบหล่อ 7 ซม. + ตั้งไม้แบบ F18A & ขอบนอก SW1 (42.8 ตร.ม.)' },
          { key: 'concrete', label: 'เทคอนกรีต F18A Lift 1 ถึง -2.50 (40.39 ม³) + พื้น SW1 (5.70 ม³) รวม 46.09 ม³' }
        ]
      },
      {
        id: 'STEP5', step_no: 5, code: 'Step 5 (Pour 3)',
        title: 'เทคอนกรีตชุดที่ 3: ท็อปฐาน F18A Lift 2 (-2.20) + Waterstop + Starter Wall (-2.00)',
        short: '5. ท็อป F18A & Starter',
        el_note: 'EL -2.50 → -2.00 ม.',
        boq: { lean_m2: 0, rebar_kg: 310.0, formwork_m2: 18.50, concrete_m3: 14.17 },
        subtasks: [
          { key: 'formwork', label: 'กั้นแบบเหล็กกล่อง SHS 4×4 ท็อปฐาน F18A (+30 ซม.) & แบบผนัง Starter Wall' },
          { key: 'rebar',    label: 'ติดตั้งแผ่นยางกันซึม PVC Waterstop 200 มม. รอบแนวผนังที่ EL -2.00 ม.' },
          { key: 'concrete', label: 'เทคอนกรีตท็อป F18A Lift 2 (11.02 ม³) + Starter Wall ถึง -2.00 ม. (3.15 ม³)' }
        ]
      },
      {
        id: 'STEP6', step_no: 6, code: 'Step 6',
        title: 'ถอดแบบฐาน + ถมทรายหลังฐาน (-1.75) + เทลีนค้ำยัน (-1.70) + รื้อค้ำยัน Strut',
        short: '6. ลีนยัน -1.70 & ถอด Strut',
        el_note: 'EL -1.70 ม. (รื้อ Strut)',
        boq: { lean_m2: 64.50, lean_m3: 3.23, rebar_kg: 0, formwork_m2: 0, concrete_m3: 0 },
        subtasks: [
          { key: 'strip_fw', label: 'ถอดไม้แบบข้างฐานราก F20A, F18A และ F1:C0 ภายในบ่อ' },
          { key: 'lean',     label: 'ถมทรายบดอัดถึง EL -1.75 ม. + เทคอนกรีตลีน 5 ซม. (EL -1.70 ม.) ยันผนังชีตไพล์' },
          { key: 'unstrut',  label: 'คลาย Preload Jack และรื้อถอนค้ำยันเหล็ก Strut / Waler H-350 (EL -1.00 ม.)' }
        ]
      },
      {
        id: 'STEP7A', step_no: 7, code: 'Step 7A (Pour 4)',
        title: 'เทคอนกรีตชุดที่ 4: ผนังปล่องลิฟต์ CORE 1A (EL -1.70 → -0.25 ม.)',
        short: '7A. เทผนัง CORE 1A',
        el_note: 'EL -1.70 → -0.25 ม.',
        boq: { lean_m2: 0, rebar_kg: 820.0, formwork_m2: 42.50, concrete_m3: 6.85 },
        subtasks: [
          { key: 'rebar',    label: 'ผูกเหล็กเสริมผนังปล่องลิฟต์ CORE 1A ขึ้นถึงระดับท้องพื้นชั้น 1' },
          { key: 'formwork', label: 'ตั้งไม้แบบผนังปล่องลิฟต์ CORE 1A ทั้งด้านในและด้านนอก (42.5 ตร.ม.)' },
          { key: 'concrete', label: 'เทคอนกรีตผนัง CORE 1A จาก EL -1.70 ถึง -0.25 ม. (6.85 ม³)' }
        ]
      },
      {
        id: 'STEP7B', step_no: 8, code: 'Step 7B (Pour 5)',
        title: 'เทคอนกรีตชุดที่ 5: ผนัง CORE 2A + ผนังถังน้ำ W2 + พื้นห้องปั๊ม (-2.00 → -0.25 ม.)',
        short: '7B. เทผนัง CORE 2A & W2',
        el_note: 'EL -2.00 → -0.25 ม.',
        boq: { lean_m2: 0, rebar_kg: 1650.0, formwork_m2: 86.40, concrete_m3: 16.40 },
        subtasks: [
          { key: 'rebar',    label: 'ผูกเหล็กผนัง CORE 2A, ผนังถังน้ำ WT01/02 (W2), พื้นห้องปั๊ม & ฝัง Sleeve ท่อ' },
          { key: 'formwork', label: 'ตั้งไม้แบบผนัง CORE 2A และผนังถังน้ำใต้ดิน W2 ครบทุกช่อง (86.4 ตร.ม.)' },
          { key: 'concrete', label: 'เทคอนกรีตผนัง CORE 2A + ผนังถังน้ำ W2 + พื้นห้องปั๊ม ถึง -0.25 ม. (16.40 ม³)' }
        ]
      },
      {
        id: 'STEP8', step_no: 9, code: 'Step 8',
        title: 'ถอดไม้แบบผนังทั้งหมด บ่มคอนกรีต & ตรวจรับโครงสร้างใต้ดินในบ่อ 100%',
        short: '8. ถอดแบบผนังจบงานบ่อ',
        el_note: 'สมบูรณ์ถึง EL -0.25 ม.',
        boq: { lean_m2: 0, rebar_kg: 0, formwork_m2: 0, concrete_m3: 0 },
        subtasks: [
          { key: 'complete', label: 'ถอดไม้แบบผนัง CORE 1A, CORE 2A, ถังน้ำ W2 และตรวจ QC กันซึมครบ 100%' }
        ]
      }
    ]

    meta_obj = {
      project: 'PYNN EKKAMAI 12',
      scene: '03B_WEB_Footing_4Layers',
      generated_at: Time.now.strftime('%Y-%m-%dT%H:%M:%S%z'),
      center_m: [CENTER_X_M, CENTER_Y_M, CENTER_Z_M],
      summary: {
        footings_count: footings_meta.size,
        outside_footings_count: footings_meta.count { |f| f[:zone] != 'pit' },
        pit_footings_count: footings_meta.count { |f| f[:zone] == 'pit' },
        footings_concrete_m3: footings_meta.sum { |f| f[:boq][:concrete_m3] }.round(2),
        footings_rebar_kg: footings_meta.sum { |f| f[:boq][:rebar_kg] }.round(1),
        footings_lean_m2: footings_meta.sum { |f| f[:boq][:lean_m2] }.round(2),
        footings_formwork_m2: footings_meta.sum { |f| f[:boq][:formwork_m2] }.round(2),
        pit_extra_concrete_m3: (5.70 + 3.15 + 6.85 + 16.40).round(2), # SW1 + Starter + Core1A + Core2A/W2/Pump = 32.10 m3
        pit_extra_rebar_kg: (385.0 + 540.0 + 310.0 + 820.0 + 1650.0).round(1),
        pit_extra_formwork_m2: (8.64 + 18.50 + 42.50 + 86.40).round(2)
      },
      footings: footings_meta,
      pit_steps: pit_steps_meta,
      exported_nodes: nodes.map { |n| n[:name] }
    }

    meta_json = JSON.pretty_generate(meta_obj)
    [
      File.join(app_dir, 'footing_bim_metadata.json'),
      File.join(app_dir, 'public', 'footing_bim_metadata.json')
    ].each do |mp|
      FileUtils.mkdir_p(File.dirname(mp))
      File.write(mp, meta_json, encoding: 'UTF-8')
    end

    {
      status: 'ok',
      elapsed_s: (Time.now - t0).round(2),
      glb_size_mb: (glb_data.bytesize / (1024.0 * 1024.0)).round(2),
      nodes_count: nodes.size,
      total_verts: total_verts_exported,
      total_tris: total_tris_exported
    }
  end
end

PynnFootingBimExporter.run!.to_json
