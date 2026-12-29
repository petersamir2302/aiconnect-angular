// The page's connection to the visitor's AI, as signals.

import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { answeringState } from '@tensorpass/aiconnect';
import { AI_CONNECT } from './provide-ai-connect';

@Injectable({ providedIn: 'root' })
export class AiConnection {
  readonly client = inject(AI_CONNECT);
  private readonly current = signal(this.client.state);

  readonly state = this.current.asReadonly();
  // What a question goes out on: the connected account, or TensorPass's free answers while some are left.
  readonly answering = computed(() => answeringState(this.current()));

  constructor() {
    inject(DestroyRef).onDestroy(this.client.subscribe((next) => this.current.set(next)));
  }
}
