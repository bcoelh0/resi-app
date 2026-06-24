# Estimates construction cost for an extension configuration.
#
# Calculation pipeline:
#   1. Floor area — for loft, depth is used directly as sqm (usable floor area).
#      For all other types, area = BASE_WIDTHS[type] × depth, using assumed widths:
#        rear (5.0m), side_return (2.0m), wraparound (6.0m)
#
#   2. Base cost — area × BASE_COST_PER_SQM[type]:
#        rear £2,400/sqm · side_return £2,600 · wraparound £2,750 · loft £2,200
#
#   3. Roof multiplier applied to base cost:
#        flat ×1.00 · pitched ×1.08 (+8%) · glazed ×1.15 (+15%)
#
#   4. Finish multiplier applied after roof:
#        standard ×1.00 · mid ×1.12 (+12%) · premium ×1.25 (+25%)
#
#   5. Glazing addition (fixed, added after multipliers):
#        bifold £6,000 · sliding £8,000 · french_doors £3,500
#
#   6. Optional additions (fixed per feature selected):
#        rooflights £2,500 · kitchen_island £4,000 · utility_zone £6,000
#        skylights £3,000 · large_glazing £5,000
#
#   7. Range — base ×0.92 (low) to base ×1.12 (high), rounded to nearest £500.
#      The asymmetric band reflects that overruns are more common than underruns.
class ExtensionEstimator
  BASE_COST_PER_SQM = {
    "rear"        => 2_400,
    "side_return" => 2_600,
    "wraparound"  => 2_750,
    "loft"        => 2_200
  }.freeze

  BASE_WIDTHS = {
    "rear"        => 5.0,
    "side_return" => 2.0,
    "wraparound"  => 6.0
  }.freeze

  ROOF_MULTIPLIERS = { "flat" => 1.00, "pitched" => 1.08, "glazed" => 1.15 }.freeze
  FINISH_MULTIPLIERS = { "standard" => 1.00, "mid" => 1.12, "premium" => 1.25 }.freeze

  GLAZING_ADDITIONS = { "bifold" => 6_000, "sliding" => 8_000, "french_doors" => 3_500 }.freeze

  OPTIONAL_ADDITIONS = {
    rooflights:     2_500,
    kitchen_island: 4_000,
    utility_zone:   6_000,
    skylights:      3_000,
    large_glazing:  5_000
  }.freeze

  Result = Data.define(:low, :high, :base, :floor_area)

  def self.call(config) = new(config).call

  def initialize(config)
    @config = config
  end

  def call
    area   = floor_area
    base   = area * BASE_COST_PER_SQM.fetch(@config.extension_type)
    base  *= ROOF_MULTIPLIERS.fetch(@config.roof_style)
    base  *= FINISH_MULTIPLIERS.fetch(@config.finish_level)
    base  += GLAZING_ADDITIONS.fetch(@config.glazing)
    base  += optional_additions

    low  = round500(base * 0.92)
    high = round500(base * 1.12)

    Result.new(low:, high:, base: round500(base), floor_area: area.round(1))
  end

  private

  def floor_area
    if @config.loft?
      @config.depth
    else
      width = BASE_WIDTHS.fetch(@config.extension_type)
      width * @config.depth
    end
  end

  def optional_additions
    OPTIONAL_ADDITIONS.sum { |key, amount| @config.public_send(key) ? amount : 0 }
  end

  def round500(val)
    (val / 500.0).round * 500
  end
end
