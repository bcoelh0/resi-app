// Stimulus controller that owns a Three.js scene showing a house with a configurable
// rear/side/loft extension. The configurator_controller drives this via the outlet API
// (updateScene), while this controller handles rendering, animation, and geometry lifecycle.
//
// Animation model: _target holds the desired config; _current holds the in-progress state.
// _interpolate() lerps depth each frame and rebuilds geometry when anything changes.
// Discrete options (type, roof, glazing) snap immediately; depth animates smoothly.

import { Controller } from "@hotwired/stimulus"
import * as THREE from "three"
import { OrbitControls } from "three/addons/controls/OrbitControls.js"

// Scene scale: 1 unit = 1 metre
const HOUSE = {
  width: 8, depth: 6, height: 5.5, roofHeight: 1.8,
  wallColor: 0xf5f0eb, roofColor: 0x4a4540, chimneyColor: 0x8b7355
}

const EXT_WALL_COLORS = { flat: 0xe8e4e0, pitched: 0xddd8d2, glazed: 0xc8d8e8 }
const GLAZING_COLORS = { bifold: 0x7ab8c8, sliding: 0x8ac8d8, french_doors: 0x6aa8b8 }
const EXT_WIDTHS = { rear: 5.0, side_return: 2.0, wraparound: 6.5, loft: 5.0 }

export default class extends Controller {
  static targets = ["canvas"]
  static values  = { config: Object }

  connect() {
    this._target  = this._parseConfig(this.configValue)
    this._current = { ...this._target }
    this._rafId   = null
    this._prefersReducedMotion =  window.matchMedia("(prefers-reduced-motion: reduce)").matches

    this._initRenderer()
    this._buildScene()
    this._startLoop()

    this._resizeObs = new ResizeObserver(() => this._onResize())
    this._resizeObs.observe(this.element)
  }

  disconnect() {
    cancelAnimationFrame(this._rafId)
    this._resizeObs?.disconnect()
    this._renderer?.dispose()
    this._controls?.dispose()
  }

  // ── Public API called by configurator_controller via outlet ─────────────────────

  updateScene(config) {
    this._target = this._parseConfig(config)
  }

  // ── Setup ─────────────────────────────────────────────────────────────────────────

  _initRenderer() {
    const canvas = this.canvasTarget
    const { w, h } = this._size()

    this._scene    = new THREE.Scene()
    this._scene.background = new THREE.Color(0x87ceeb)
    this._scene.fog        = new THREE.FogExp2(0xc9e8f5, 0.012)

    this._renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    this._renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this._renderer.setSize(w, h, false)
    this._renderer.shadowMap.enabled  = true
    this._renderer.shadowMap.type     = THREE.PCFSoftShadowMap
    this._renderer.outputColorSpace   = THREE.SRGBColorSpace
    this._renderer.toneMapping        = THREE.ACESFilmicToneMapping
    this._renderer.toneMappingExposure = 1.15

    this._camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 200)
    this._camera.position.set(18, 12, 22)

    this._controls = new OrbitControls(this._camera, this._renderer.domElement)
    this._controls.target.set(0, 2.5, 2)
    this._controls.enableDamping  = true
    this._controls.dampingFactor  = 0.06
    this._controls.minDistance    = 10
    this._controls.maxDistance    = 40
    this._controls.maxPolarAngle  = Math.PI / 2.05
    this._controls.autoRotate     = true
    this._controls.autoRotateSpeed = 0.3
    this._controls.addEventListener("start", () => { this._controls.autoRotate = false })
    this._controls.update()
  }

  _buildScene() {
    this._addLights()
    this._addGround()
    this._houseGroup = new THREE.Group()
    this._scene.add(this._houseGroup)
    this._buildHouse()
    // _extGroup is rebuilt on every config change; kept separate so _houseGroup is never touched
    this._extGroup = new THREE.Group()
    this._scene.add(this._extGroup)
    this._applyGeometry(this._current)
  }

  // ── Lighting ──────────────────────────────────────────────────────────────────────

  _addLights() {
    this._scene.add(new THREE.AmbientLight(0xfff8f0, 1.2))

    const sun = new THREE.DirectionalLight(0xfffbe8, 3.5)
    sun.position.set(12, 20, 10)
    sun.castShadow = true
    Object.assign(sun.shadow.mapSize, { width: 2048, height: 2048 })
    Object.assign(sun.shadow.camera, { near: 0.5, far: 80, left: -20, right: 20, top: 20, bottom: -20 })
    sun.shadow.bias = -0.001
    this._scene.add(sun)

    const fill = new THREE.DirectionalLight(0xe8f0ff, 0.35)
    fill.position.set(-8, 6, -6)
    this._scene.add(fill)

    this._scene.add(new THREE.HemisphereLight(0x8080a0, 0x404020, 0.3))
  }

  // ── House ─────────────────────────────────────────────────────────────────────────

  _buildHouse() {
    const g = this._houseGroup

    // Body
    this._addMesh(g, new THREE.BoxGeometry(HOUSE.width, HOUSE.height, HOUSE.depth),
      HOUSE.wallColor, 0, HOUSE.height / 2, 0, { cast: true, receive: true })

    // Pitched roof
    const roofMesh = this._pitchedRoof(HOUSE.width + 0.4, HOUSE.roofHeight, HOUSE.depth + 0.4, HOUSE.roofColor)
    roofMesh.position.set(0, HOUSE.height, 0)
    roofMesh.castShadow = true
    g.add(roofMesh)

    // Chimney
    this._addMesh(g, new THREE.BoxGeometry(0.8, 1.6, 0.8),
      HOUSE.chimneyColor, -2.5, HOUSE.height + HOUSE.roofHeight * 0.5, -1, { cast: true })

    // Front windows + door
    const glassMat  = new THREE.MeshLambertMaterial({ color: 0x5b7fa6, transparent: true, opacity: 0.75 })
    const frameMat  = new THREE.MeshLambertMaterial({ color: 0xffffff })
    const doorMat   = new THREE.MeshLambertMaterial({ color: 0x2d4a6e })
    const fz = HOUSE.depth / 2 + 0.02

    ;[[-2.5, 3.2], [0.5, 3.2], [-2.5, 1.2], [0.5, 1.2], [2.8, 2.2]].forEach(([x, y]) => {
      g.add(this._mesh(new THREE.BoxGeometry(1.4, 1.6, 0.06), frameMat, x, y, fz))
      g.add(this._mesh(new THREE.BoxGeometry(1.1, 1.3, 0.04), glassMat, x, y, fz + 0.04))
    })

    g.add(this._mesh(new THREE.BoxGeometry(1.0, 2.2, 0.08), doorMat, 3.0, 1.1, fz + 0.04))
  }

  // ── Extension ─────────────────────────────────────────────────────────────────────

  _applyGeometry(state) {
    // Dispose geometries explicitly — Three.js does not GC GPU resources automatically
    while (this._extGroup.children.length) {
      const c = this._extGroup.children[0]
      c.geometry?.dispose()
      this._extGroup.remove(c)
    }

    const { depth, type, roof, glazing } = state
    const d = Math.max(depth, 0.1)

    // Loft dormer sits on the roof rather than extending from the rear wall — entirely different geometry
    if (type === "loft") { this._buildLoftDormer(d); return }

    const w    = EXT_WIDTHS[type] ?? 5
    const extH = HOUSE.height - 0.6
    const posX = this._extX(type, w)
    const posZ = HOUSE.depth / 2 + d / 2

    const wallMat = new THREE.MeshLambertMaterial({ color: EXT_WALL_COLORS[roof] ?? 0xe8e4e0 })

    // Body
    const body = this._mesh(new THREE.BoxGeometry(w, extH, d), wallMat, posX, extH / 2, posZ)
    body.castShadow = body.receiveShadow = true
    this._extGroup.add(body)

    // Roof
    this._buildExtRoof(roof, w, d, extH, posX, posZ)

    // Rear glazing
    this._buildGlazing(glazing, w, extH, posX, posZ + d / 2)
  }

  _buildExtRoof(style, w, d, extH, posX, posZ) {
    const g = this._extGroup
    if (style === "flat") {
      const top = this._mesh(new THREE.BoxGeometry(w + 0.12, 0.18, d + 0.12),
        new THREE.MeshLambertMaterial({ color: 0x3a3530 }), posX, extH + 0.09, posZ)
      top.castShadow = true
      g.add(top)
    } else if (style === "pitched") {
      const rm = this._pitchedRoof(w + 0.2, 1.2, d + 0.2, 0x4a4540)
      rm.position.set(posX, extH, posZ)
      rm.castShadow = true
      g.add(rm)
    } else if (style === "glazed") {
      const panel = this._mesh(new THREE.BoxGeometry(w, 0.1, d + 0.2),
        new THREE.MeshLambertMaterial({ color: 0xa8c8d8, transparent: true, opacity: 0.5 }),
        posX, extH + 0.22, posZ + 0.15)
      panel.rotation.x = -0.1
      g.add(panel)

      // Ridge + frame members
      const beamMat = new THREE.MeshLambertMaterial({ color: 0x505050 })
      g.add(this._mesh(new THREE.BoxGeometry(w, 0.07, 0.07), beamMat, posX, extH + 0.26, posZ + d / 2))
      g.add(this._mesh(new THREE.BoxGeometry(0.07, 0.07, d), beamMat, posX - w / 2, extH + 0.2, posZ))
      g.add(this._mesh(new THREE.BoxGeometry(0.07, 0.07, d), beamMat, posX + w / 2, extH + 0.2, posZ))
    }
  }

  _buildGlazing(type, w, extH, posX, rearZ) {
    const g       = this._extGroup
    const glColor = GLAZING_COLORS[type] ?? GLAZING_COLORS.bifold
    const glassMat = new THREE.MeshLambertMaterial({ color: glColor, transparent: true, opacity: 0.68 })
    const frameMat = new THREE.MeshLambertMaterial({ color: 0xd0c8c0 })

    if (type === "french_doors") {
      const pw = w * 0.34, ph = extH * 0.72
      ;[-1, 1].forEach(side => {
        const ox = posX + side * (pw / 2 + 0.1)
        g.add(this._mesh(new THREE.BoxGeometry(pw + 0.1, ph + 0.1, 0.07), frameMat, ox, ph / 2 + 0.1, rearZ))
        g.add(this._mesh(new THREE.BoxGeometry(pw, ph, 0.05), glassMat, ox, ph / 2 + 0.1, rearZ + 0.05))
      })
    } else {
      const pw = w * 0.84, ph = extH * 0.76
      g.add(this._mesh(new THREE.BoxGeometry(pw + 0.1, ph + 0.1, 0.07), frameMat, posX, ph / 2 + 0.1, rearZ))
      g.add(this._mesh(new THREE.BoxGeometry(pw, ph, 0.05), glassMat, posX, ph / 2 + 0.1, rearZ + 0.05))

      if (type === "sliding") {
        // Vertical dividers
        for (let i = 1; i <= 2; i++) {
          const dx = posX - pw / 2 + (pw / 3) * i
          g.add(this._mesh(new THREE.BoxGeometry(0.055, ph, 0.06),
            frameMat, dx, ph / 2 + 0.1, rearZ + 0.06))
        }
      }
    }
  }

  _buildLoftDormer(depth = 30) {
    const g = this._extGroup
    const mat  = new THREE.MeshLambertMaterial({ color: HOUSE.wallColor })
    const t  = Math.min(Math.max((depth - 20) / 30, 0), 1)
    const dw = HOUSE.width * (0.38 + 0.34 * t), dh = 2.2, dd = 2.0
    const topY = HOUSE.height + HOUSE.roofHeight * 0.38

    const dormer = this._mesh(new THREE.BoxGeometry(dw, dh, dd), mat, 0, topY + dh / 2, -HOUSE.depth / 2 + dd * 0.6)
    dormer.castShadow = true
    g.add(dormer)

    const roofMesh = this._pitchedRoof(dw + 0.1, 0.8, dd + 0.1, HOUSE.roofColor)
    roofMesh.position.set(0, topY + dh, -HOUSE.depth / 2 + dd * 0.6)
    g.add(roofMesh)

    const glassMat = new THREE.MeshLambertMaterial({ color: 0x7ab8c8, transparent: true, opacity: 0.7 })
    g.add(this._mesh(new THREE.BoxGeometry(dw * 0.7, dh * 0.6, 0.07), glassMat,
      0, topY + dh * 0.55, -HOUSE.depth / 2 + dd + 0.035))
  }

  // ── Ground ────────────────────────────────────────────────────────────────────────

  _addGround() {
    const ground = this._mesh(new THREE.PlaneGeometry(80, 80),
      new THREE.MeshLambertMaterial({ color: 0x5a8a3c }), 0, 0, 0)
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    this._scene.add(ground)

    const path = this._mesh(new THREE.BoxGeometry(2.0, 0.02, 14),
      new THREE.MeshLambertMaterial({ color: 0x8a7a6a }), 3.2, 0.01, 10)
    this._scene.add(path)
  }

  // ── Render loop ──────────────────────────────────────────────────────────────────

  _startLoop() {
    const tick = () => {
      this._rafId = requestAnimationFrame(tick)
      this._controls.update()
      this._interpolate()
      this._renderer.render(this._scene, this._camera)
    }
    tick()
  }

  _interpolate() {
    const t = this._target, c = this._current
    if (!t || !c) return

    // speed=1.0 snaps immediately to respect the OS-level reduced-motion preference
    const speed     = this._prefersReducedMotion ? 1.0 : 0.09
    const prevDepth = c.depth

    c.depth = c.depth + (t.depth - c.depth) * speed

    const depthChanged   = Math.abs(c.depth - prevDepth) > 0.005
    const discreteChange = c.type !== t.type || c.roof !== t.roof ||
                           c.glazing !== t.glazing || c.loft !== t.loft

    // Rebuild geometry only when something actually changed, not every frame
    if (depthChanged || discreteChange) {
      c.type    = t.type
      c.roof    = t.roof
      c.glazing = t.glazing
      c.loft    = t.loft
      this._applyGeometry(c)
    }
  }

  // ── Helpers ────────────────────────────────────────────────────────────────────────

  _parseConfig(cfg) {
    const type = cfg.extension_type ?? "rear"
    return {
      depth:   parseFloat(cfg.depth ?? 4),
      type,
      roof:    cfg.roof_style ?? "flat",
      glazing: cfg.glazing ?? "bifold",
      loft:    type === "loft"
    }
  }

  _extX(type, w) {
    // side_return abuts the left wall; wraparound offset keeps it visually centred on the join
    if (type === "side_return") return -(HOUSE.width / 2 + w / 2)
    if (type === "wraparound")  return -0.75
    return 0
  }

  _pitchedRoof(w, h, d, color) {
    const shape = new THREE.Shape()
    shape.moveTo(-w / 2, 0)
    shape.lineTo(0, h)
    shape.lineTo(w / 2, 0)
    shape.closePath()
    const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false })
    geo.translate(0, 0, -d / 2)
    return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }))
  }

  _mesh(geo, mat, x, y, z) {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    return m
  }

  _addMesh(parent, geo, color, x, y, z, { cast = false, receive = false } = {}) {
    const m = this._mesh(geo, new THREE.MeshLambertMaterial({ color }), x, y, z)
    m.castShadow    = cast
    m.receiveShadow = receive
    parent.add(m)
    return m
  }

  _size() {
    const el = this.element
    const w = el.clientWidth  || 800
    const h = el.clientHeight || 500
    return { w, h }
  }

  _onResize() {
    const { w, h } = this._size()
    if (!w || !h) return
    this._camera.aspect = w / h
    this._camera.updateProjectionMatrix()
    this._renderer.setSize(w, h, false)
  }
}
