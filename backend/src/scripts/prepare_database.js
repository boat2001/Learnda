'use strict';
require('../config/loadEnv').loadEnv();
process.env.RUN_STARTUP_MAINTENANCE = 'true';
const app = require('../app');
const { sequelize } = require('../models');
app.init().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => sequelize.close());
