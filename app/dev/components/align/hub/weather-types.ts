// weather-types.ts — presentation re-export of the canonical weather types/logic.
// The real definitions live in lib/weather/types.ts (shared with the server
// adapter); this keeps the types discoverable alongside the Hub weather components
// and preserves the existing import path ("./weather-types").

export type { WeatherKind, CurrentWeather, ForecastDay, WeatherData, WeatherViewState } from "@/lib/weather/types";
export { WEATHER_ATTRIBUTION, conditionKind } from "@/lib/weather/types";
