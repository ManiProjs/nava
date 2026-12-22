Pod::Spec.new do |s|
  s.name           = 'NavaCast'
  s.version        = '1.0.0'
  s.summary        = 'The AirPlay picker for Nava'
  s.author         = 'Nava'
  s.homepage       = 'https://github.com/ManiProjs/nava'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'AVKit'
  s.source_files   = '**/*.swift'
end
