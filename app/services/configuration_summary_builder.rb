class ConfigurationSummaryBuilder
  TYPE_LABELS    = { "rear" => "rear", "side_return" => "side-return", "wraparound" => "wraparound", "loft" => "loft" }.freeze
  ROOF_LABELS    = { "flat" => "flat-roof", "pitched" => "pitched-roof", "glazed" => "glazed-roof" }.freeze
  GLAZING_LABELS = { "bifold" => "bifold doors", "sliding" => "sliding doors", "french_doors" => "French doors" }.freeze
  LAYOUT_LABELS  = { "kitchen_diner" => "kitchen-diner", "family_room" => "family room", "home_office" => "home office", "utility_storage" => "utility and storage space" }.freeze
  FINISH_LABELS  = { "standard" => "standard", "mid" => "mid-spec", "premium" => "premium" }.freeze

  CONFIDENCE_TONE = {
    "High"   => "a relatively strong planning outlook",
    "Medium" => "a moderate planning outlook worth exploring with an architect",
    "Low"    => "a more complex planning picture that warrants early professional advice"
  }.freeze

  def self.call(config, estimate, planning)
    new(config, estimate, planning).call
  end

  def initialize(config, estimate, planning)
    @config   = config
    @estimate = estimate
    @planning = planning
  end

  def call
    parts = []
    parts << lead_clause
    parts << feature_clause if optional_features.any?
    parts << outcome_clause
    parts << cost_note if cost_pressure?
    parts.join(" ")
  end

  private

  def lead_clause
    if @config.loft?
      "A #{finish_label} loft conversion of around #{@estimate.floor_area.to_i} sqm with #{glazing_label} and a #{roof_label}"
    else
      size_desc = "#{depth_label} #{type_label} extension"
      "A #{finish_label} #{size_desc} with #{glazing_label} and a #{roof_label}"
    end
  end

  def feature_clause
    features = optional_features
    return nil if features.empty?
    "including #{features.to_sentence}"
  end

  def outcome_clause
    "could create a #{layout_label}, with #{confidence_tone}."
  end

  def cost_note
    "Premium finish and specialist glazing choices may push the budget toward the higher end of the range."
  end

  def cost_pressure?
    @config.finish_level == "premium" && (@config.roof_style == "glazed" || @config.large_glazing)
  end

  def optional_features
    items = []
    items << "rooflights" if @config.rooflights
    items << "a kitchen island" if @config.kitchen_island
    items << "a utility zone" if @config.utility_zone
    items << "skylights" if @config.skylights
    items << "large glazed openings" if @config.large_glazing
    items
  end

  def depth_label
    d = @config.depth
    d == d.to_i ? "#{d.to_i}m" : "#{d}m"
  end

  def type_label       = TYPE_LABELS.fetch(@config.extension_type)
  def roof_label       = ROOF_LABELS.fetch(@config.roof_style)
  def glazing_label    = GLAZING_LABELS.fetch(@config.glazing)
  def layout_label     = LAYOUT_LABELS.fetch(@config.layout_intent)
  def finish_label     = FINISH_LABELS.fetch(@config.finish_level)
  def confidence_tone  = CONFIDENCE_TONE.fetch(@planning.confidence)
end

class Array
  def to_sentence
    case length
    when 0 then ""
    when 1 then first
    when 2 then "#{first} and #{last}"
    else "#{self[0..-2].join(", ")}, and #{last}"
    end
  end
end
