import { ApiError, api } from "@/lib/api";
import { emitScan } from "@/lib/scan-bus";
import { useScannerRuntime } from "@/store/scanner";

/**
 * Till side of "phone as scanner": opens a pairing channel on the server, then long-polls it
 * and forwards each code the phone sends to the scan bus.
 */
let loop: AbortController | null = null;

const runtime = () => useScannerRuntime.getState();

async function pollLoop(code: string, ctrl: AbortController, resume: boolean) {
  let after = 0;
  if (resume) {
    // After a reload, skip codes that were scanned while this page was not listening.
    try {
      after = (await api.scanRelay.poll(code, 0, ctrl.signal, 0)).seq;
    } catch {
      // handled by the loop below
    }
  }
  while (!ctrl.signal.aborted) {
    try {
      const res = await api.scanRelay.poll(code, after, ctrl.signal);
      for (const s of res.scans) emitScan(s.code, "phone");
      after = res.seq;
      runtime().set({
        phoneStatus: "waiting",
        ...(res.scans.length ? { phoneLastAt: Date.now() } : {}),
      });
    } catch (e) {
      if (ctrl.signal.aborted) return;
      if (e instanceof ApiError && (e.status === 404 || e.status === 401)) {
        runtime().set({ phoneCode: null, phoneStatus: "idle" });
        return;
      }
      runtime().set({ phoneStatus: "error" });
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

function startLoop(code: string, resume: boolean) {
  loop?.abort();
  const ctrl = new AbortController();
  loop = ctrl;
  void pollLoop(code, ctrl, resume);
}

/** Creates a new pairing code (replaces the previous one for this user). */
export async function pairPhone(): Promise<string> {
  const { code } = await api.scanRelay.open();
  runtime().set({ phoneCode: code, phoneStatus: "waiting", phoneLastAt: null });
  startLoop(code, false);
  return code;
}

/** Resumes listening after a page reload (pairing kept in sessionStorage). */
export function resumePhone() {
  const code = runtime().phoneCode;
  if (code && !loop) startLoop(code, true);
}

export async function unpairPhone() {
  const code = runtime().phoneCode;
  loop?.abort();
  loop = null;
  runtime().set({ phoneCode: null, phoneStatus: "idle", phoneLastAt: null });
  if (code) await api.scanRelay.close(code).catch(() => undefined);
}

/** Stops listening without closing the channel (logout / unmount). */
export function stopPhoneLoop() {
  loop?.abort();
  loop = null;
}
