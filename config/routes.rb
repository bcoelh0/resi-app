Rails.application.routes.draw do
  get "up" => "rails/health#show", as: :rails_health_check

  scope "/extension_configurator", controller: :extension_configurator do
    get "/",        action: :show,    as: :extension_configurator
    get "/insights", action: :insights, as: :insights_extension_configurator
  end

  root "extension_configurator#show"
end
