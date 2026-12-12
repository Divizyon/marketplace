/**
 * BroadcastChannel taklidi (yalnızca testler): aynı addaki diğer kanallara, gönderen hariç, sıradaki
 * görevde iletir (tarayıcıdaki gibi eşzamansız). `sent` tüm mesajları tutar.
 */
export class FakeBroadcastChannel {
  static open: FakeBroadcastChannel[] = [];
  static sent: { name: string; message: unknown }[] = [];
  static reset() {
    FakeBroadcastChannel.open = [];
    FakeBroadcastChannel.sent = [];
  }

  onmessage: ((event: MessageEvent) => void) | null = null;
  constructor(readonly name: string) {
    FakeBroadcastChannel.open.push(this);
  }
  postMessage(message: unknown) {
    FakeBroadcastChannel.sent.push({ name: this.name, message });
    const data = structuredClone(message);
    for (const other of FakeBroadcastChannel.open) {
      if (other !== this && other.name === this.name) {
        setTimeout(() => other.onmessage?.({ data } as MessageEvent), 0);
      }
    }
  }
  close() {
    FakeBroadcastChannel.open = FakeBroadcastChannel.open.filter((c) => c !== this);
  }
}
