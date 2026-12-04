/** Server-side calls (getServerSideProps) go straight to the exam API. */
export const API_INTERNAL = (process.env.EXAM_API_URL || 'http://127.0.0.1:5100').replace(/\/+$/, '');

export async function serverGet<T>(path: string): Promise<{ status: number; data: T | null }> {
  try {
    const res = await fetch(`${API_INTERNAL}/v1${path}`, { headers: { accept: 'application/json' } });
    return { status: res.status, data: res.ok ? ((await res.json()) as T) : null };
  } catch {
    return { status: 503, data: null };
  }
}
