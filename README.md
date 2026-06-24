# Resi — Instant Extension Configurator

A Rails 8 web app that lets homeowners configure a home extension and instantly see it rendered in 3D alongside a cost estimate and planning approval confidence score.

## What it does

Users select an extension type (rear, side return, wraparound, or loft), adjust depth, roof style, glazing, finishes, and optional extras. Every change is reflected immediately in a few ways:

- **Live 3D preview** — a Three.js scene updates instantly as settings change: extension geometry, roof shape, glazing type, and depth all animate in real time
- **Cost estimate** — low/high range rounded to the nearest £500
- **Planning confidence** — High / Medium / Low with contextual risk notes

The 3D view and the insights panel update through separate paths: the scene rebuilds client-side via a Stimulus outlet (no server round-trip), while the insights panel is fetched from the server via a Turbo Frame after a 120ms debounce.

## Stack

- Ruby 3.3 / Rails 8.1
- SQLite (development)
- Hotwire (Turbo + Stimulus) for live UI updates
- Tailwind CSS
- Three.js (via importmap CDN) for the 3D house preview

## Setup

```bash
bin/setup   # installs gems, prepares database, starts server
```

Or step by step:

```bash
bundle install
bin/rails db:prepare
bin/dev
```

## Key files

| Path | Purpose |
|---|---|
| `app/services/extension_estimator.rb` | Cost calculation pipeline |
| `app/services/planning_risk_assessor.rb` | Planning confidence scoring |
| `app/models/extension_configuration.rb` | Config value object |
| `app/javascript/controllers/configurator_controller.js` | Stimulus orchestrator — manages state, drives outlet and server updates |
| `app/javascript/controllers/house_scene_controller.js` | Three.js scene — builds house geometry and animates extension changes |
