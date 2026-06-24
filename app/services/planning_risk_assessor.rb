# Estimates planning approval confidence for an extension configuration.
#
# Scores the design from extension type and key choices (depth, roof, glazing,
# layout), maps the result to a confidence band, and returns contextual risk notes.
#
# Base scores reflect typical UK planning scrutiny by extension type:
#   rear (78) — most straightforward, well within permitted development norms
#   loft (72) — reliable but structurally dependent
#   side_return (68) — common in terraced houses, narrower tolerances
#   wraparound (55) — complex footprint, often outside PD rights
#
# Adjustments layer on risk factors:
#   depth > 4m:  -10  (may exceed standard PD threshold, could require full planning)
#   depth > 6m:  -12  (cumulative with above — depths >6m take -22 total vs base)
#   glazed roof: -6   (adds thermal and structural review burden)
#   large glazing: -4
#   pitched roof: +4  (planners prefer it — matches surrounding character)
#   wraparound + depth > 4m: -8 extra (compounding risk)
#   layout utility_storage: -2 / home_office: +2 (minor intent signal)
#   rooflights: +1
#
# Final score is clamped to 0–100 and mapped to a confidence band:
#   >= 75 → High, >= 55 → Medium, else Low

class PlanningRiskAssessor
  BASE_SCORES = {
    "rear"        => 78,
    "side_return" => 68,
    "wraparound"  => 55,
    "loft"        => 72
  }.freeze

  CONFIDENCE_BANDS = [
    [ 75, "High" ],
    [ 55, "Medium" ],
    [ 0,  "Low" ]
  ].freeze

  Result = Data.define(:confidence, :score, :risks)

  def self.call(config) = new(config).call

  def initialize(config)
    @config = config
  end

  def call
    score = adjusted_score
    confidence = band_for(score)
    Result.new(confidence:, score:, risks: risk_notes)
  end

  private

  def adjusted_score
    score = BASE_SCORES.fetch(@config.extension_type)
    score -= 10 if @config.depth > 4
    score -= 12 if @config.depth > 6
    score -= 6  if @config.roof_style == "glazed"
    score -= 4  if @config.large_glazing
    score += 4  if @config.roof_style == "pitched"
    score -= 2  if @config.layout_intent == "utility_storage"
    score += 2  if @config.layout_intent == "home_office"
    score -= 8  if @config.wraparound? && @config.depth > 4
    score += 1  if @config.rooflights
    score.clamp(0, 100)
  end

  def band_for(score)
    CONFIDENCE_BANDS.find { |threshold, _| score >= threshold }.last
  end

  def risk_notes
    notes = []
    notes << "Larger footprint may increase planning scrutiny." if @config.depth > 4
    notes << "Project size may require tighter cost and structural review." if @config.depth > 6
    notes << "Specialist glazing can increase both cost and technical complexity." if @config.roof_style == "glazed"
    notes << "Wraparound extensions often involve more complex planning considerations." if @config.wraparound?
    notes << "Narrow-site access may affect construction logistics." if @config.extension_type == "side_return"
    notes << "Loft projects depend heavily on roof structure and head height." if @config.loft?
    notes << "Premium finishes can increase budget volatility." if @config.finish_level == "premium"
    notes << "Large glazed openings may affect thermal and structural specifications." if @config.large_glazing
    notes.first(4)
  end
end
