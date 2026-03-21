module.exports = {
  apps: [
    {
      name: "tatsuytb-bot",
      script: "index.js",
      cwd: __dirname,
      instances: 1,
      autorestart: true,
      watch: false,
      max_restarts: 10,
      restart_delay: 3000,
      kill_timeout: 10000,
      out_file: "./logs/pm2-out.log",
      error_file: "./logs/pm2-err.log",
      merge_logs: true,
      env: {
        NODE_ENV: "production",
        PORT: process.env.PORT || 2006
      }
    }
  ]
};
