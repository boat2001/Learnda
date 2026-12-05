const fs = require('fs');
const path = require('path');
const vm = require('vm');

test('lesson loading completes while analytics is still pending', async () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../../frontend/src/services/contentService.js'), 'utf8')
    .replace(/import api from '\.\/api';/, '')
    .replace('export const contentService', 'const contentService')
    .replace('export default contentService;', '');
  const lesson = { success: true, content: { id: 'lesson', type: 'lesson' } };
  const context = {
    api: {
      content: { getById: jest.fn().mockResolvedValue(lesson) },
      analytics: { trackEvent: jest.fn(() => new Promise(() => {})) },
    },
    console,
  };
  vm.runInNewContext(`${source}; this.service = contentService;`, context);
  await expect(context.service.getContentById('lesson')).resolves.toEqual(lesson);
  expect(context.api.analytics.trackEvent).toHaveBeenCalled();
});
