'use strict';
// Moves learners onto the short Learnda ID style: initials plus three digits
// (Kwame Asante Boateng -> kab427). IDs made before 2026-12-07 were the first
// name plus four digits (kwame4821). An ID already made of the learner's
// initials and digits is left alone. Only users.learner_id changes; PINs,
// devices and progress are untouched. Dry run by default; pass --apply to write.
//
//   node src/scripts/migrate_learner_ids.js
//   node src/scripts/migrate_learner_ids.js --apply
require('../config/loadEnv').loadEnv();

async function main() {
  const apply = process.argv.includes('--apply');
  const db = require('../models');
  const access = require('../services/learnerAccess');
  const { sequelize, User } = db;
  const { Op } = require('sequelize');
  await sequelize.authenticate();

  const learners = await User.findAll({
    where: { learner_id: { [Op.ne]: null } },
    attributes: ['id', 'full_name', 'learner_id'],
    order: [['created_at', 'ASC']],
  });

  let moved = 0;
  for (const user of learners) {
    const stem = access.idStem(user.full_name);
    if (new RegExp(`^${stem}[0-9]{3,4}$`).test(user.learner_id)) continue;
    // eslint-disable-next-line no-await-in-loop
    const next = await access.createLearnerId(user.full_name);
    console.log(`${user.learner_id.toUpperCase()} -> ${next.toUpperCase()}  (${user.full_name})`);
    // eslint-disable-next-line no-await-in-loop
    if (apply) await user.update({ learner_id: next });
    moved += 1;
  }

  console.log(`${learners.length} learners with an ID; ${moved} ${apply ? 'moved' : 'would move'} to the new style.`);
  if (!apply && moved) console.log('Dry run. Pass --apply to save.');
  await sequelize.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
