import { classroom, type useLearning } from './session';
export function assignment() {
  return sessionStorage.getItem('itcraft.assignment');
}
export async function recordTask(
  ctx: ReturnType<typeof useLearning>,
  activity: string,
  task: string,
  evidence: Record<string, unknown>,
) {
  const ticket = ctx.visitor?.ticket,
    id = assignment();
  if (!ticket || !id) return;
  try {
    await classroom(ctx.client, 'record', {
      ticket,
      id,
      activity,
      task,
      evidence,
    });
    sessionStorage.removeItem('class.error');
  } catch {
    sessionStorage.setItem(
      'class.error',
      'Class progress could not sync. Submit your answer again.',
    );
  }
}
