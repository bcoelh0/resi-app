import { Controller } from "@hotwired/stimulus"

const DEFAULTS = {
  extension_type: "rear",
  depth: 4.0,
  roof_style: "flat",
  glazing: "bifold",
  layout_intent: "kitchen_diner",
  finish_level: "mid",
  rooflights: false,
  kitchen_island: false,
  utility_zone: false,
  skylights: false,
  large_glazing: false
}

export default class extends Controller {
  static targets = [
    "form",
    "typeBtn", "roofBtn", "glazingBtn", "layoutBtn", "finishBtn", "toggleBtn",
    "depthSlider", "depthValue", "depthMin", "depthMax", "depthLabel", "depthHint"
  ]

  static values = {
    insightsUrl: String
  }

  static outlets = ["house-scene"]

  connect() {
    this.state = { ...DEFAULTS }
    this._debounceTimer = null
    this._syncStateFromDOM()
    // Initial insights load handled by server-render; no XHR needed on connect
  }

  // ── Type selection ──────────────────────────────────────────────────────────

  setType(e) {
    const value = e.currentTarget.dataset.value
    this.state.extension_type = value
    this._updateButtonGroup("typeBtn", value)
    this._updateDepthRangeForType(value)
    this._afterChange()
  }

  // ── Depth slider ────────────────────────────────────────────────────────────

  updateDepth(e) {
    const val = parseFloat(e.currentTarget.value)
    this.state.depth = val
    this._renderDepthDisplay(val)
    this._afterChange()
  }

  // ── Roof style ──────────────────────────────────────────────────────────────

  setRoof(e) {
    const value = e.currentTarget.dataset.value
    this.state.roof_style = value
    this._updateButtonGroup("roofBtn", value)
    this._afterChange()
  }

  // ── Glazing ─────────────────────────────────────────────────────────────────

  setGlazing(e) {
    const value = e.currentTarget.dataset.value
    this.state.glazing = value
    this._updateButtonGroup("glazingBtn", value)
    this._afterChange()
  }

  // ── Layout intent ────────────────────────────────────────────────────────────

  setLayout(e) {
    const value = e.currentTarget.dataset.value
    this.state.layout_intent = value
    this._updateButtonGroup("layoutBtn", value)
    this._afterChange()
  }

  // ── Finish level ─────────────────────────────────────────────────────────────

  setFinish(e) {
    const value = e.currentTarget.dataset.value
    this.state.finish_level = value
    this._updateButtonGroup("finishBtn", value)
    this._afterChange()
  }

  // ── Option toggles ────────────────────────────────────────────────────────────

  toggleOption(e) {
    const btn = e.currentTarget
    const key = btn.dataset.key
    const current = this.state[key]
    const next = !current
    this.state[key] = next

    // Toggle visual state
    btn.setAttribute("aria-checked", next)
    if (next) {
      btn.classList.add("bg-violet-600")
      btn.classList.remove("bg-stone-200")
      btn.querySelector("span").classList.add("translate-x-4")
      btn.querySelector("span").classList.remove("translate-x-0")
    } else {
      btn.classList.remove("bg-violet-600")
      btn.classList.add("bg-stone-200")
      btn.querySelector("span").classList.remove("translate-x-4")
      btn.querySelector("span").classList.add("translate-x-0")
    }

    this._afterChange()
  }

  // ── Presets ────────────────────────────────────────────────────────────────────

  applyPreset(e) {
    const preset = JSON.parse(e.currentTarget.dataset.preset)
    this._applyState(preset)
  }

  // ── Reset ─────────────────────────────────────────────────────────────────────

  reset() {
    this._applyState(DEFAULTS)
  }

  // ── Private ─────────────────────────────────────────────────────────────────────

  _applyState(newState) {
    this.state = {
      extension_type: newState.extension_type ?? DEFAULTS.extension_type,
      depth: parseFloat(newState.depth ?? DEFAULTS.depth),
      roof_style: newState.roof_style ?? DEFAULTS.roof_style,
      glazing: newState.glazing ?? DEFAULTS.glazing,
      layout_intent: newState.layout_intent ?? DEFAULTS.layout_intent,
      finish_level: newState.finish_level ?? DEFAULTS.finish_level,
      rooflights: this._parseBool(newState.rooflights ?? DEFAULTS.rooflights),
      kitchen_island: this._parseBool(newState.kitchen_island ?? DEFAULTS.kitchen_island),
      utility_zone: this._parseBool(newState.utility_zone ?? DEFAULTS.utility_zone),
      skylights: this._parseBool(newState.skylights ?? DEFAULTS.skylights),
      large_glazing: this._parseBool(newState.large_glazing ?? DEFAULTS.large_glazing)
    }

    this._renderFullDOM()
    this._afterChange()
  }

  _syncStateFromDOM() {
    // Read initial state from existing DOM (server-rendered)
    this.state.extension_type = this._activeValue("typeBtn") ?? DEFAULTS.extension_type
    this.state.roof_style = this._activeValue("roofBtn") ?? DEFAULTS.roof_style
    this.state.glazing = this._activeValue("glazingBtn") ?? DEFAULTS.glazing
    this.state.layout_intent = this._activeValue("layoutBtn") ?? DEFAULTS.layout_intent
    this.state.finish_level = this._activeValue("finishBtn") ?? DEFAULTS.finish_level

    if (this.hasDepthSliderTarget) {
      this.state.depth = parseFloat(this.depthSliderTarget.value)
    }

    this.toggleBtnTargets.forEach(btn => {
      const key = btn.dataset.key
      this.state[key] = btn.getAttribute("aria-checked") === "true"
    })
  }

  // Propagate the user changes to the 3D scene and the insights panel
  _afterChange() {
    // 1. Instant 3D update via outlet (houseScene controller)
    if (this.hasHouseSceneOutlet) {
      this.houseSceneOutlets.forEach(outlet => outlet.updateScene(this.state))
    }

    // 2. Debounced server round-trip for insights panel (right side)
    this._scheduleInsightsRefresh()
  }

  _scheduleInsightsRefresh() {
    clearTimeout(this._debounceTimer)
    this._debounceTimer = setTimeout(() => {
      this._fetchInsights()
    }, 120)
  }

  _fetchInsights() {
    const params = new URLSearchParams()
    Object.entries(this.state).forEach(([k, v]) => {
      params.set(`config[${k}]`, v)
    })

    const url = `${this.insightsUrlValue}?${params.toString()}`

    // Use Turbo's frame src mechanism — set src and Turbo fetches + replaces the frame
    const frame = document.getElementById("insights-panel")
    if (!frame) return

    frame.style.opacity = "0.7"
    frame.style.transition = "opacity 150ms ease"
    frame.setAttribute("src", url)

    // Fade back in once Turbo has loaded the frame
    frame.addEventListener("turbo:frame-load", () => {
      frame.style.transition = "opacity 200ms ease"
      frame.style.opacity = "1"
    }, { once: true })
  }

  // ── DOM helpers ───────────────────────────────────────────────────────────────────

  _renderFullDOM() {
    const s = this.state

    // Button groups
    this._updateButtonGroup("typeBtn", s.extension_type)
    this._updateButtonGroup("roofBtn", s.roof_style)
    this._updateButtonGroup("glazingBtn", s.glazing)
    this._updateButtonGroup("layoutBtn", s.layout_intent)
    this._updateButtonGroup("finishBtn", s.finish_level)

    // Depth slider — set value FIRST, then update range metadata
    // (range update must not overwrite state.depth with stale slider value)
    if (this.hasDepthSliderTarget) {
      this.depthSliderTarget.value = s.depth
    }
    this._updateDepthRangeForType(s.extension_type)

    // Toggles
    this.toggleBtnTargets.forEach(btn => {
      const key = btn.dataset.key
      const on = !!s[key]
      btn.setAttribute("aria-checked", on)
      const knob = btn.querySelector("span")
      if (on) {
        btn.classList.add("bg-violet-600")
        btn.classList.remove("bg-stone-200")
        knob.classList.add("translate-x-4")
        knob.classList.remove("translate-x-0")
      } else {
        btn.classList.remove("bg-violet-600")
        btn.classList.add("bg-stone-200")
        knob.classList.remove("translate-x-4")
        knob.classList.add("translate-x-0")
      }
    })
  }

  _updateButtonGroup(targetName, activeValue) {
    const active = "border-violet-500 bg-violet-50 text-violet-700 shadow-sm"
    const inactive = "border-stone-200 bg-white text-stone-600"

    this[`${targetName}Targets`].forEach(btn => {
      const isActive = btn.dataset.value === activeValue
      if (isActive) {
        btn.classList.remove(...inactive.split(" "))
        btn.classList.add(...active.split(" "))
        // Update inner checkmark for layout buttons
        const check = btn.querySelector("svg")?.closest("span")
        if (check) check.classList.replace("text-stone-300", "text-violet-500")
      } else {
        btn.classList.remove(...active.split(" "))
        btn.classList.add(...inactive.split(" "))
        const check = btn.querySelector("svg")?.closest("span")
        if (check) check.classList.replace("text-violet-500", "text-stone-300")
      }
    })
  }

  _updateDepthRangeForType(type) {
    const slider = this.hasDepthSliderTarget ? this.depthSliderTarget : null
    if (!slider) return

    if (type === "loft") {
      slider.min = "20"; slider.max = "50"; slider.step = "1"
      // Only clamp if out of loft range
      if (parseFloat(slider.value) < 20 || parseFloat(slider.value) > 50) {
        slider.value = "30"; this.state.depth = 30
      }
      if (this.hasDepthMinTarget)   this.depthMinTarget.textContent   = "20 sqm"
      if (this.hasDepthMaxTarget)   this.depthMaxTarget.textContent   = "50 sqm"
      if (this.hasDepthLabelTarget) this.depthLabelTarget.textContent = "Floor Area"
      if (this.hasDepthHintTarget)  this.depthHintTarget.textContent  = "Approximate usable loft floor area"
    } else {
      slider.min = "2"; slider.max = "8"; slider.step = "0.5"
      // Only clamp if out of non-loft range
      if (parseFloat(slider.value) > 8 || parseFloat(slider.value) < 2) {
        slider.value = "4"; this.state.depth = 4
      }
      if (this.hasDepthMinTarget)   this.depthMinTarget.textContent   = "2m"
      if (this.hasDepthMaxTarget)   this.depthMaxTarget.textContent   = "8m"
      if (this.hasDepthLabelTarget) this.depthLabelTarget.textContent = "Depth"
      if (this.hasDepthHintTarget)  this.depthHintTarget.textContent  = "Measured from the rear wall of the house"
    }
    this._renderDepthDisplay(this.state.depth)
  }

  _renderDepthDisplay(val) {
    if (!this.hasDepthValueTarget) return
    const isLoft = this.state.extension_type === "loft"
    this.depthValueTarget.textContent = isLoft ? `${Math.round(val)} sqm` : `${val}m`
  }

  _activeValue(targetName) {
    const active = this[`${targetName}Targets`]?.find(btn =>
      btn.classList.contains("border-violet-500")
    )
    return active?.dataset.value ?? null
  }

  _parseBool(val) {
    if (typeof val === "boolean") return val
    return ["true", "1", "yes"].includes(String(val).toLowerCase())
  }
}
