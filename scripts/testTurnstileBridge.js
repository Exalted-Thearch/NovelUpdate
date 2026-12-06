import { checkTurnstileBridge } from '../src/turnstileBridge.js';

try {
  const result = await checkTurnstileBridge();
  console.log('Python bridge reachable:', result.service);
} catch (error) {
  console.error('Python bridge test failed:', error.message);
  process.exitCode = 1;
}
