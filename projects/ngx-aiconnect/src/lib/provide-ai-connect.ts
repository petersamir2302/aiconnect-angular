// Registers the page's one AiConnect client with Angular's injector.

import { InjectionToken, makeEnvironmentProviders } from '@angular/core';
import type { EnvironmentProviders } from '@angular/core';
import { AiConnect } from '@tensorpass/aiconnect';
import type { AiConnectOptions } from '@tensorpass/aiconnect';

export const AI_CONNECT = new InjectionToken<AiConnect>('The AiConnect client of the page');

// The client looks for the wallet as soon as it exists, so the factory builds it when something first injects it.
export function provideAiConnect(options: AiConnectOptions = {}): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: AI_CONNECT, useFactory: () => new AiConnect(options) }]);
}
