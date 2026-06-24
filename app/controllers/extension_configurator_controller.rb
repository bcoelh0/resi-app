class ExtensionConfiguratorController < ApplicationController
  before_action :set_insights_panel_data
  def show
  end

  def insights
    render partial: "insights_frame", locals: {
      config: @config, estimate: @estimate, planning: @planning, summary: @summary
    }
  end

  private

  def set_insights_panel_data
    @config   = build_config
    @estimate = ExtensionEstimator.call(@config)
    @planning = PlanningRiskAssessor.call(@config)
    @summary  = ConfigurationSummaryBuilder.call(@config, @estimate, @planning)
  end

  def build_config
    ExtensionConfiguration.new(config_params)
  end

  def config_params
    return {} unless params[:config]
    params.require(:config).permit(
      :extension_type, :depth, :roof_style, :glazing,
      :layout_intent, :finish_level,
      :rooflights, :kitchen_island, :utility_zone, :skylights, :large_glazing
    )
  end
end
