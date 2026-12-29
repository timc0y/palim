import { resetCopy } from './copy.js';
import { $ } from './elements.js';

/**
 * The personal MCP token in Settings. A new token is shown once and cleared when its section
 * closes, the account changes or a later action replaces it.
 * @param {{ account: () => any, api: Function, busy: Function }} studio
 */
export function tokenSettings({ account, api, busy }) {
  let tokenViewVersion = 0;
  function clearToken() {
    tokenViewVersion++;
    resetCopy($('copy-token'));
    $('token-value').hidden = true;
    $('token-secret').value = '';
    const status = $('token-status');
    status.textContent = '';
    status.className = 'action-feedback';
    status.setAttribute('role', 'status');
  }
  function syncTokenState(hasToken) {
    const badge = $('token-badge');
    if (hasToken === null) {
      badge.textContent = 'Unknown';
      badge.dataset.state = 'unknown';
      $('create-token').textContent = 'Check token status';
      $('revoke-token').hidden = true;
      return;
    }
    badge.textContent = hasToken ? 'Active' : 'None';
    badge.dataset.state = hasToken ? 'active' : 'none';
    $('create-token').textContent = hasToken ? 'Replace token' : 'Create token';
    $('revoke-token').hidden = !hasToken;
  }
  $('personal-token').addEventListener('toggle', () => {
    if (!$('personal-token').open) clearToken();
  });
  for (const action of ['create', 'revoke']) {
    $(action + '-token').addEventListener('click', async () => {
      if (account()?.hasMcpToken === null) {
        clearToken();
        await busy($('create-token'), async () => {
          const owner = account().id;
          const latest = await api('/api/account');
          if (account()?.id !== owner || latest.id !== owner) return;
          account().hasMcpToken = latest.hasMcpToken;
          $('token-status').textContent = latest.hasMcpToken
            ? 'A token is active.'
            : 'No personal token is active.';
        });
        syncTokenState(account()?.hasMcpToken);
        return;
      }
      let prompt =
        'Allow clients with this token to read your files, create books and send to your saved Kindle addresses?';
      if (action === 'revoke')
        prompt = 'Revoke your personal token? Every client using it will lose access.';
      else if (account()?.hasMcpToken)
        prompt = 'Replace your personal token? Clients using the old token will need the new one.';
      if (!window.confirm(prompt)) return;
      clearToken();
      const version = tokenViewVersion;
      const owner = account()?.id;
      const status = $('token-status');
      const button = $(action + '-token');
      button.textContent =
        action === 'revoke' ? 'Revoking…' : account()?.hasMcpToken ? 'Replacing…' : 'Creating…';
      button.setAttribute('aria-busy', 'true');
      $('create-token').disabled = $('revoke-token').disabled = true;
      try {
        const result = await api('/api/mcp-token', {
          method: action === 'create' ? 'POST' : 'DELETE',
        });
        const active = 'hasMcpToken' in result ? !!result.hasMcpToken : !!result.token;
        if (!account() || account().id !== owner) return;
        account().hasMcpToken = active;
        if (
          version !== tokenViewVersion ||
          !$('personal-token').open ||
          $('studio-settings').hidden
        )
          return;
        if (result.token) {
          $('token-value').hidden = false;
          $('token-secret').value = result.token;
          $('token-secret').focus();
          $('token-secret').select();
        } else {
          status.textContent = 'Token revoked.';
        }
      } catch (e) {
        if (version !== tokenViewVersion || !$('personal-token').open) return;
        let message = e.message;
        if (['NETWORK_ERROR', 'UNREADABLE_RESPONSE'].includes(e.code) || e.status >= 500) {
          message =
            'Couldn’t confirm the token change. Check its status before making another change.';
          try {
            const latest = await api('/api/account');
            if (latest.id !== owner || account()?.id !== owner) return;
            account().hasMcpToken = latest.hasMcpToken;
            message = latest.hasMcpToken
              ? 'A token is active. Replace it if you need a new token to copy.'
              : 'No personal token is active.';
          } catch {
            if (account()?.id === owner) account().hasMcpToken = null;
          }
          if (version !== tokenViewVersion || !$('personal-token').open) return;
        }
        status.textContent = message;
        status.className = 'action-feedback error';
        status.setAttribute('role', 'alert');
      } finally {
        button.removeAttribute('aria-busy');
        $('revoke-token').textContent = 'Revoke token';
        syncTokenState(account()?.hasMcpToken);
        $('create-token').disabled = $('revoke-token').disabled = false;
        if (
          document.activeElement === document.body &&
          $('personal-token').open &&
          !$('studio-settings').hidden
        )
          (button.hidden ? $('create-token') : button).focus();
      }
    });
  }
  return { clearToken, syncTokenState };
}
