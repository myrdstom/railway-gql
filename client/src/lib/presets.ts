// Ready-made images that need no env vars and fit the Railway Free plan per-service limits
// (image <= 4 GB, RAM <= 0.5 GB). Image sizes are compressed linux/amd64 sizes read from each
// registry; RAM figures are typical idle usage and only a guide.

export interface Preset {
  image: string;
  label: string;
  description: string;
  /** Port to expose publicly; null for non-HTTP services. */
  port: number | null;
  imageMb: number;
  typicalRamMb: number;
}

export const PRESETS: Preset[] = [
  { image: "traefik/whoami", label: "whoami", description: "Echoes request details", port: 80, imageMb: 5, typicalRamMb: 5 },
  { image: "nginx:alpine", label: "Nginx", description: "Web server welcome page", port: 80, imageMb: 26, typicalRamMb: 10 },
  { image: "httpd:alpine", label: "Apache httpd", description: "\"It works!\" page", port: 80, imageMb: 21, typicalRamMb: 10 },
  { image: "caddy:alpine", label: "Caddy", description: "Caddy welcome page", port: 80, imageMb: 25, typicalRamMb: 20 },
  { image: "nginxdemos/hello", label: "Nginx hello", description: "Shows server name and address", port: 80, imageMb: 23, typicalRamMb: 10 },
  { image: "mendhak/http-https-echo", label: "HTTP echo", description: "Echoes requests as JSON", port: 8080, imageMb: 66, typicalRamMb: 40 },
  { image: "kennethreitz/httpbin", label: "httpbin", description: "HTTP request & response playground", port: 80, imageMb: 214, typicalRamMb: 60 },
  { image: "quay.io/prometheus/prometheus", label: "Prometheus", description: "Metrics server UI", port: 9090, imageMb: 114, typicalRamMb: 80 },
  { image: "louislam/uptime-kuma:1", label: "Uptime Kuma", description: "Uptime monitoring dashboard", port: 3001, imageMb: 156, typicalRamMb: 120 },
  { image: "grafana/grafana:latest", label: "Grafana", description: "Dashboards UI (admin / admin)", port: 3000, imageMb: 503, typicalRamMb: 150 },
  { image: "redis:7-alpine", label: "Redis", description: "In-memory store (private, no public URL)", port: null, imageMb: 16, typicalRamMb: 5 },
];

export const findPreset = (image: string) => PRESETS.find((p) => p.image === image.trim());
