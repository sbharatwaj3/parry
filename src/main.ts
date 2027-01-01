import './style.css';
import { App } from './ui/app';
import { SAVE_KEY } from './core/save';

const boot = document.querySelector<HTMLElement>('#boot')!;
let failed = false;

/** Last line of defence: say what happened and offer a way on. */
function fail(error: unknown): void {
  if (failed) return;
  failed = true;
  console.error(error);
  const say = document.createElement('span');
  say.textContent = 'Something went wrong and the round could not go on. Reloading usually fixes it. Your save is still here.';
  const acts = document.createElement('div');
  acts.className = 'acts';
  const reload = document.createElement('button');
  reload.textContent = 'Reload';
  reload.onclick = () => location.reload();
  const reset = document.createElement('button');
  reset.textContent = 'Reset save and reload';
  reset.onclick = () => {
    if (!confirm('This clears all scores and settings. Continue?')) return;
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // Storage is blocked, so there is nothing to clear.
    }
    location.reload();
  };
  acts.append(reload, reset);
  boot.replaceChildren(say, acts);
  boot.setAttribute('role', 'alert');
  boot.hidden = false;
  document.body.append(boot);
}

window.addEventListener('error', (e) => {
  if (e.error) fail(e.error);
});
window.addEventListener('unhandledrejection', (e) => fail(e.reason));

async function main(): Promise<void> {
  const fonts = Promise.all([document.fonts.load('40px Rakkas'), document.fonts.load('700 16px "Alegreya Sans"'), document.fonts.load('500 16px "Alegreya Sans"')]);
  // A missing font is not worth waiting for.
  await Promise.race([fonts.catch(() => undefined), new Promise((r) => setTimeout(r, 2500))]);
  const app = new App(document.querySelector<HTMLElement>('#ui')!, document.querySelector<HTMLCanvasElement>('#stage')!);
  app.start();
  if (!failed) boot.remove();
  // Handle for the browser test scripts in e2e/.
  (globalThis as { parry?: App }).parry = app;
}

main().catch(fail);
