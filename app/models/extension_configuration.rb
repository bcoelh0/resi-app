class ExtensionConfiguration
  EXTENSION_TYPES = %w[rear side_return wraparound loft].freeze
  ROOF_STYLES = %w[flat pitched glazed].freeze
  GLAZING_TYPES = %w[bifold sliding french_doors].freeze
  LAYOUT_INTENTS = %w[kitchen_diner family_room home_office utility_storage].freeze
  FINISH_LEVELS = %w[standard mid premium].freeze

  DEFAULTS = {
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
  }.freeze

  attr_reader :extension_type, :depth, :roof_style, :glazing,
              :layout_intent, :finish_level,
              :rooflights, :kitchen_island, :utility_zone, :skylights, :large_glazing

  def initialize(params = {})
    merged = DEFAULTS.merge(symbolize(params))
    @extension_type  = coerce_enum(merged[:extension_type], EXTENSION_TYPES, DEFAULTS[:extension_type])
    @depth           = clamp_depth(merged[:depth].to_f, @extension_type)
    @roof_style      = coerce_enum(merged[:roof_style], ROOF_STYLES, DEFAULTS[:roof_style])
    @glazing         = coerce_enum(merged[:glazing], GLAZING_TYPES, DEFAULTS[:glazing])
    @layout_intent   = coerce_enum(merged[:layout_intent], LAYOUT_INTENTS, DEFAULTS[:layout_intent])
    @finish_level    = coerce_enum(merged[:finish_level], FINISH_LEVELS, DEFAULTS[:finish_level])
    @rooflights      = truthy?(merged[:rooflights])
    @kitchen_island  = truthy?(merged[:kitchen_island])
    @utility_zone    = truthy?(merged[:utility_zone])
    @skylights       = truthy?(merged[:skylights])
    @large_glazing   = truthy?(merged[:large_glazing])
  end

  def loft? = extension_type == "loft"
  def wraparound? = extension_type == "wraparound"

  def to_h
    {
      extension_type:, depth:, roof_style:, glazing:,
      layout_intent:, finish_level:,
      rooflights:, kitchen_island:, utility_zone:, skylights:, large_glazing:
    }
  end

  private

  BASE_WIDTHS = { "rear" => 5.0, "side_return" => 2.0, "wraparound" => 6.0 }.freeze

  def symbolize(hash)
    # ActionController::Parameters#to_unsafe_h returns HashWithIndifferentAccess
    # (string keys), so we chain .to_h to get a plain Ruby Hash before transforming.
    raw = hash.respond_to?(:to_unsafe_h) ? hash.to_unsafe_h.to_h : hash.to_h
    raw.transform_keys(&:to_sym)
  end

  def coerce_enum(value, valid, default)
    valid.include?(value.to_s) ? value.to_s : default
  end

  def clamp_depth(val, type)
    type == "loft" ? val.clamp(20.0, 50.0) : val.clamp(2.0, 8.0)
  end

  def truthy?(val)
    return val if [true, false].include?(val)
    %w[1 true yes on].include?(val.to_s.downcase)
  end
end
