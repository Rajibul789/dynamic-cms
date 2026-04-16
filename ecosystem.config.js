// ecosystem.config.js
// Usage:
//   pm2 start ecosystem.config.js --env production
//   pm2 save
//   pm2 startup

module.exports = {
  apps: [
    {
      name: "dynamic-cms",
      script: "./node_modules/.bin/next",
      args: "start",

      // Cluster mode: one process per CPU core for load distribution.
      // Use instances: 1 if your server has < 2 GB RAM.
      instances: "max",
      exec_mode: "cluster",

      // Do not watch for file changes in production
      watch: false,

      // Restart the app if it exceeds 512 MB RAM (tune per server)
      max_memory_restart: "512M",

      // Minimum 5 seconds uptime before marking a restart as "stable"
      min_uptime: "5s",

      // Restart up to 10 times within 5 minutes before giving up
      max_restarts: 10,

      // Graceful shutdown: wait up to 10 s for in-flight requests to complete
      kill_timeout: 10000,

      // Environment — production
      env_production: {
        NODE_ENV: "production",
        PORT: 3000,
        NEXT_TELEMETRY_DISABLED: "1",
      },

      // Log configuration
      error_file: "/var/log/dynamic-cms/pm2-error.log",
      out_file: "/var/log/dynamic-cms/pm2-out.log",
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
      merge_logs: true,
    },
  ],
};
