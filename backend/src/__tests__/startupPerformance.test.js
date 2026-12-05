const config = require('../config/env');
const db = require('../models');

test('production request initialization authenticates without schema repairs or seeding', async () => {
  const startup = { ...config.startup };
  Object.assign(config.startup, { runMaintenance: false, dbSyncMode: 'none', seedDefaultPlans: false });
  const authenticate = jest.spyOn(db.sequelize, 'authenticate').mockResolvedValue();
  const query = jest.spyOn(db.sequelize, 'query').mockRejectedValue(new Error('Unexpected startup query'));
  const freePlan = jest.spyOn(db.Plan, 'initializeFreePlan').mockResolvedValue();
  try {
    await db.connectAndSync();
    expect(authenticate).toHaveBeenCalledTimes(1);
    expect(query).not.toHaveBeenCalled();
    expect(freePlan).not.toHaveBeenCalled();
  } finally {
    Object.assign(config.startup, startup);
    jest.restoreAllMocks();
  }
});
