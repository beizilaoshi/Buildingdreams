import config from '../playwright.config';
export default { ...config, testDir: '.', testMatch: 'usability-launch-ui.spec.ts' };
