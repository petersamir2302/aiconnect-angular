// What stands between the visitor and an answer: the wallet to approve, an account to sign in to, or nothing yet.

import { Component, inject } from '@angular/core';
import { failureCodeOf, WEB_ACCOUNT_NAMES } from '@tensorpass/aiconnect';
import { AiConnection } from 'ngx-aiconnect';
import { Language } from './language';

@Component({
  selector: 'app-connect-step',
  template: `
    @let words = language.words();
    @let state = connection.state();
    <h3>{{ words.connectTitle }}</h3>
    <p>{{ words.connectWhy }}</p>
    <div role="status">
      @switch (state.status) {
        @case ('checking') { <p>{{ words.checking }}</p> }
        @case ('connecting') { <p>{{ words.connecting }}</p> }
        @case ('signingIn') { <p>{{ words.signingIn(names[state.account]) }}</p> }
        @case ('error') { <p class="alert">{{ failure(state) }}</p> }
        @case ('noWallet') {
          @if (state.signInFailure) { <p class="alert">{{ words.signInFailed }}</p> }
          @if (state.free?.ended; as ended) { <p>{{ words.failures[ended] }}</p> }
          @if (connection.localAccess() === 'denied') { <p class="alert">{{ words.appBlocked }}</p> }
        }
      }
    </div>
    <div class="row">
      @switch (state.status) {
        @case ('noWallet') {
          @let route = connection.walletRoute();
          @switch (route.kind) {
            @case ('install') {
              <a class="button primary" target="_blank" rel="noreferrer" [href]="route.url">{{ words.addWallet }}</a>
              <button type="button" (click)="client.reloadForWallet()">{{ words.walletAdded }}</button>
            }
            @case ('androidApp') { <button type="button" class="primary" (click)="client.handOverToApp()">{{ words.openApp }}</button> }
            @case ('iphoneSafari') { <a class="button primary" target="_blank" rel="noreferrer" [href]="route.appUrl">{{ words.addWallet }}</a> }
            @case ('iphoneBrowser') {
              @if (route.safariUrl; as safari) { <a class="button primary" [href]="safari">{{ words.openSafari }}</a> }
              <a class="button" [href]="route.appUrl">{{ words.openWallet }}</a>
            }
          }
          @for (account of client.webAccounts; track account) {
            <button type="button" (click)="client.signIn(account)">{{ words.signInWith(names[account]) }}</button>
          }
        }
        @case ('signingIn') { <button type="button" (click)="client.cancelSignIn()">{{ words.stop }}</button> }
        @case ('disconnected') { <button type="button" class="primary" (click)="client.connect()">{{ words.connect }}</button> }
        @case ('error') { <button type="button" class="primary" (click)="client.connect()">{{ words.connect }}</button> }
      }
    </div>
  `,
  styles: `
    :host { display: block; padding: 1rem; border: 1px solid var(--line); border-radius: var(--round); background: var(--surface); }
    h3, p { margin: 0; }
    h3 { font-size: 1rem; }
    p { margin-top: .375rem; font-size: .875rem; }
    .row { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: .875rem; }
  `,
})
export class ConnectStep {
  protected readonly language = inject(Language);
  protected readonly connection = inject(AiConnection);
  protected readonly client = this.connection.client;
  protected readonly names = WEB_ACCOUNT_NAMES;

  protected failure(error: unknown): string {
    const { failures, failed } = this.language.words();
    return failures[failureCodeOf(error) ?? 'wallet_error'] ?? failed;
  }
}
