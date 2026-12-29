// The page's connection to the visitor's AI, as signals.

import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { answeringState } from '@tensorpass/aiconnect';
import type { WalletRoute } from '@tensorpass/aiconnect';
import { AI_CONNECT } from './provide-ai-connect';

@Injectable({ providedIn: 'root' })
export class AiConnection {
  readonly client = inject(AI_CONNECT);
  private readonly current = signal(this.client.state);

  readonly state = this.current.asReadonly();
  // What a question goes out on: the connected account, or TensorPass's free answers while some are left.
  readonly answering = computed(() => answeringState(this.current()));

  private readonly carried = signal('');
  // How a visitor without the wallet gets it on this device. A link out of the browser takes the carried question along.
  readonly walletRoute = computed<WalletRoute>(() => {
    this.carried();
    return this.client.walletRoute;
  });
  private readonly access = signal(this.client.localAccess);
  // On Android, whether the browser lets the page reach the TensorPass app: `denied` once the visitor blocked it.
  readonly localAccess = this.access.asReadonly();
  private readonly brought = signal('');
  // The question a reload or another browser brought here, for the question box. The visitor sends it: anyone can write
  // a link that carries one.
  readonly draft = this.brought.asReadonly();

  constructor() {
    const { client } = this;
    const endings = [
      client.subscribe((next) => this.current.set(next)),
      client.onLocalAccessChange(() => this.access.set(client.localAccess)),
      client.onCarriedQuestion((question) => this.brought.set(question)),
    ];
    inject(DestroyRef).onDestroy(() => endings.forEach((end) => end()));
  }

  // Keeps a question that waits for a connection through the way to the wallet. An empty text forgets it.
  carryQuestion(question: string): void {
    this.client.carryQuestion(question);
    this.carried.set(question);
  }
}
