'use strict';
'require view';
'require form';

return view.extend({
	render: function() {
		let m, s, o;

		m = new form.Map('gogogo', _('gogogo Client'),
			_('Connect outbound to a relay, expose selected local services, and forward remote services to local ports. Enable the client role on the General Settings page. It can run alongside a local relay when the role is Both.'));

		s = m.section(form.NamedSection, 'client', 'client', _('Client settings'));
		s.addremove = false;

		s.tab('connection', _('Connection'));
		s.tab('certificates', _('Certificates'));
		s.tab('expose', _('Exposed services'));
		s.tab('forward', _('Local forwards'));
		s.tab('access', _('Access control'));
		s.tab('logging', _('Logging'));

		o = s.taboption('connection', form.Value, 'server', _('Relay address'),
			_('Relay host and port, for example relay.example.com:7000.'));
		o.placeholder = 'relay.example.com:7000';
		o.rmempty = false;

		o = s.taboption('connection', form.Value, 'name', _('Client name'),
			_('Must exactly match the CN of this client certificate.'));
		o.placeholder = 'a';
		o.rmempty = false;

		o = s.taboption('connection', form.Value, 'server_name', _('Relay TLS name'),
			_('Optional. Overrides the name used to verify the relay certificate. Defaults to the host part of the relay address.'));
		o.placeholder = 'relay.example.com';

		o = s.taboption('connection', form.ListValue, 'direct', _('Direct connections'));
		o.value('auto', _('Automatic'));
		o.value('off', _('Off'));
		o.default = 'auto';
		o.description = _('Automatic tries a QUIC direct path between clients and silently falls back to the relay. Off always uses the relay.');

		o = s.taboption('connection', form.Value, 'direct_listen', _('Direct listen address'),
			_('UDP listen address for direct connections. The default :0 picks a random port.'));
		o.placeholder = ':0';

		o = s.taboption('connection', form.Value, 'max_streams', _('Maximum streams'));
		o.datatype = 'uinteger';
		o.placeholder = '256';

		o = s.taboption('connection', form.Value, 'connect_timeout', _('Connect timeout'),
			_('Go duration such as 10s.'));
		o.placeholder = '10s';

		o = s.taboption('certificates', form.Value, 'cert', _('Client certificate'));
		o.placeholder = '/etc/gogogo/client/tls.crt';
		o.rmempty = false;

		o = s.taboption('certificates', form.Value, 'key', _('Client private key'),
			_('Must be readable by root and have mode 0600.'));
		o.placeholder = '/etc/gogogo/client/tls.key';
		o.rmempty = false;

		o = s.taboption('certificates', form.Value, 'ca', _('CA certificate'),
			_('Used to verify the relay and peer certificates.'));
		o.placeholder = '/etc/gogogo/client/ca.crt';
		o.rmempty = false;

		o = s.taboption('expose', form.DynamicList, 'expose', _('Exposed services'),
			_('One service per entry in name=host:port form. Only these services can be reached through the relay. Payloads are end-to-end encrypted, but service names, target clients and traffic sizes are visible to the relay.'));
		o.placeholder = 'web=192.168.1.50:8080';

		o = s.taboption('expose', form.DynamicList, 'expose_mode', _('Expose modes'),
			_('Optional per-service override in name=auto|http|https|tcp form. The default auto mode guesses HTTP or HTTPS from the port.'));
		o.placeholder = 'web=https';

		o = s.taboption('expose', form.DynamicList, 'expose_ca', _('Upstream CA files'),
			_('Optional extra CA certificates used to verify HTTPS upstreams.'));
		o.placeholder = '/etc/gogogo/client/upstream-ca.crt';

		o = s.taboption('forward', form.DynamicList, 'forward', _('Local forwards'),
			_('One forward per entry in listen=target/service form. The target is the client that exposes the service.'));
		o.placeholder = '127.0.0.1:8080=office/openwrt';

		o = s.taboption('access', form.DynamicList, 'allow_client', _('Allowed clients'),
			_('If set, only these client names may access services exposed by this client. Empty allows every client signed by the same CA.'));
		o.placeholder = 'b';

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
