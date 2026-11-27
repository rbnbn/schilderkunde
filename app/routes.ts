import { index, route, type RouteConfig } from "@react-router/dev/routes"

export default [
  index("routes/start.tsx"),
  route("lernen/:arg?", "routes/lernen.tsx"),
  route("katalog/:cat?", "routes/katalog.tsx"),
  route("*", "routes/nicht-gefunden.tsx"),
] satisfies RouteConfig
