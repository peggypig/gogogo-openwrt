'use strict';
'require view';

return view.extend({
	render: function() {
		return E('div', { class: 'cbi-section' }, [
			E('h2', {}, _('Firewall and Certificates')),
			E('p', {}, _('This package does not create, modify or remove firewall rules. The hints below describe what must be reachable; apply them with your own firewall tooling.')),

			E('h3', {}, _('Relay firewall')),
			E('ul', {}, [
				E('li', {}, _('Allow inbound TCP on the relay listen port (default 7000) from client networks.')),
				E('li', {}, _('When direct connections are automatic, also allow inbound UDP on the relay listen port (default 7000) for the address observer.')),
				E('li', {}, _('Clients use outbound TCP to the relay port. Direct connections additionally use outbound UDP to the relay and to peer-observed addresses.'))
			]),
			E('p', {}, _('If UDP is blocked or NAT traversal fails, direct connections silently fall back to the relay. No rule changes are required for that fallback.')),

			E('h3', {}, _('Client firewall')),
			E('ul', {}, [
				E('li', {}, _('Allow outbound TCP to the relay address and port.')),
				E('li', {}, _('Allow outbound UDP when direct connections are automatic.')),
				E('li', {}, _('No inbound port needs to be opened for the relay path. Local forward listeners default to 127.0.0.1.'))
			]),

			E('h3', {}, _('Running both roles')),
			E('ul', {}, [
				E('li', {}, _('Set Role to Both on General Settings. The relay and client run as separate procd processes under the same gogogo service, each with its own settings section and certificate directory.')),
				E('li', {}, _('Issue a separate certificate for each process. The relay certificate CN and SAN must match the relay name; the client certificate CN must match Client name.')),
				E('li', {}, _('To connect the local client to the local relay, use 127.0.0.1:7000 as Relay address and set Relay TLS name to a name present in the relay certificate, for example relay.example.com.')),
				E('li', {}, _('If Relay Allowed clients is set, include the local client name in that list.')),
				E('li', {}, _('Direct connections may fall back to the relay for the co-located client because loopback candidates are rejected. Keep Direct listen address at :0 so it does not collide with the relay UDP observer port.'))
			]),

			E('h3', {}, _('Certificates')),
			E('p', {}, _('All certificates come from one offline CA. Keep the CA private key off the router. The relay verifies clients with the CA certificate; clients verify the relay and each other with the same CA.')),
			E('pre', {}, [
				'# On a trusted machine, using the gogogo binary:',
				'gogogo pki init --out ./pki',
				'',
				'# Relay certificate: CN and SAN must match the name clients use',
				'gogogo pki issue --ca ./pki/ca.crt --ca-key ./pki/ca.key \\',
				'  --name relay --dns relay.example.com --days 365 \\',
				'  --out ./pki/nodes/relay',
				'',
				'# One certificate per client: CN equals the client name',
				'gogogo pki issue --ca ./pki/ca.crt --ca-key ./pki/ca.key \\',
				'  --name a --days 365 --out ./pki/nodes/a'
			].join('\n')),
			E('p', {}, _('Install the relay certificate and key as /etc/gogogo/relay/tls.crt and /etc/gogogo/relay/tls.key, and the CA certificate as /etc/gogogo/relay/ca.crt. Install each client certificate, key and the same CA certificate under /etc/gogogo/client/. Private keys must be readable by root only (mode 0600); gogogo refuses looser permissions.')),
			E('p', {}, _('If the relay is reached by IP address, add --ip 203.0.113.10 when issuing its certificate, or set Relay TLS name on the client to a name present in the certificate.')),

			E('h3', {}, _('HTTP upstreams and DNS')),
			E('p', {}, _('For an entry such as openwrt=a.com:80, the exposing client rewrites the HTTP Host header to a.com and connects to the address in the entry. The router that exposes the service must resolve that name to the intended server through its normal DNS configuration; this package does not edit DNS or /etc/hosts.')),

			E('h3', {}, _('Status file')),
			E('p', {}, _('The relay writes /var/run/gogogo/status.json for LuCI. It is root-owned, mode 0600, written atomically, and is not a network service. /var/run is on tmpfs, so updates do not wear flash. The file is removed when the service stops normally or when the relay role is not running; after a crash, LuCI compares its PID with the running relay process and marks mismatched snapshots as stale.'))
		]);
	}
});
