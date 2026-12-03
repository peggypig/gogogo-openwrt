'use strict';
'require view';
'require form';

return view.extend({
	render: function() {
		let m, s, o;

		m = new form.Map('gogogo', _('gogogo Relay'),
			_('Accept authenticated client connections, expose their declared services, and publish a read-only status snapshot to the LuCI overview page. Enable the relay role on the General Settings page. It can run alongside a local client when the role is Both.'));

		s = m.section(form.NamedSection, 'relay', 'relay', _('Relay settings'));
		s.addremove = false;

		s.tab('network', _('Network'));
		s.tab('tls', _('Certificates'));
		s.tab('limits', _('Limits'));
		s.tab('access', _('Access control'));
		s.tab('logging', _('Logging'));

		o = s.taboption('network', form.Value, 'listen', _('Listen address'),
			_('TCP address for client connections, for example :7000 or 0.0.0.0:7000.'));
		o.placeholder = ':7000';

		o = s.taboption('network', form.ListValue, 'direct', _('Direct connections'));
		o.value('auto', _('Automatic'));
		o.value('off', _('Off'));
		o.default = 'auto';
		o.description = _('Automatic enables QUIC direct-path signaling and a UDP address observer. Off keeps all traffic on the relay.');

		o = s.taboption('network', form.Value, 'udp_listen', _('UDP observer address'),
			_('Optional. Defaults to the same host and port as the TCP listen address. Only used when direct connections are automatic.'));
		o.placeholder = ':7000';

		o = s.taboption('tls', form.Value, 'cert', _('Relay certificate'));
		o.placeholder = '/etc/gogogo/relay/tls.crt';
		o.rmempty = false;

		o = s.taboption('tls', form.Value, 'key', _('Relay private key'),
			_('Must be readable by root and have mode 0600.'));
		o.placeholder = '/etc/gogogo/relay/tls.key';
		o.rmempty = false;

		o = s.taboption('tls', form.Value, 'client_ca', _('Client CA certificate'),
			_('Used to verify client certificates.'));
		o.placeholder = '/etc/gogogo/relay/ca.crt';
		o.rmempty = false;

		o = s.taboption('limits', form.Value, 'max_clients', _('Maximum clients'));
		o.datatype = 'uinteger';
		o.placeholder = '100';

		o = s.taboption('limits', form.Value, 'max_streams', _('Maximum streams per client'));
		o.datatype = 'uinteger';
		o.placeholder = '256';

		o = s.taboption('limits', form.Value, 'handshake_timeout', _('Handshake timeout'),
			_('Go duration such as 10s.'));
		o.placeholder = '10s';

		o = s.taboption('access', form.DynamicList, 'allowed_client', _('Allowed clients'),
			_('If set, only these client names may register. Empty allows every client signed by the same CA.'));
		o.placeholder = 'a';

		o = s.taboption('access', form.DynamicList, 'revoked_serial', _('Revoked serials'),
			_('Certificates with these serial numbers are rejected. Decimal or 0x-prefixed hex.'));
		o.placeholder = '0x51ec...';

		o = s.taboption('logging', form.ListValue, 'log_level', _('Log level'));
		o.value('off', _('Off'));
		o.value('debug', _('Debug'));
		o.value('info', _('Info'));
		o.value('warn', _('Warning'));
		o.value('error', _('Error'));
		o.default = 'info';

		o = s.taboption('logging', form.ListValue, 'log_format', _('Log format'));
		o.value('text', _('Text'));
		o.value('json', _('JSON'));
		o.default = 'text';

		return m.render();
	}
});
