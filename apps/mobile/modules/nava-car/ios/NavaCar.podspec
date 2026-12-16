Pod::Spec.new do |s|
  s.name           = 'NavaCar'
  s.version        = '1.0.0'
  s.summary        = 'CarPlay lists for Nava'
  s.author         = 'Nava'
  s.homepage       = 'https://github.com/ManiProjs/nava'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'CarPlay'
  s.source_files   = '**/*.swift'
end
