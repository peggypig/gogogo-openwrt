'use strict';
'require view';
'require form';

return view.extend({
	render: function() {
		let m, s, o;

		m = new form.Map('gogogo', _('gogogo'),
			_('Run a relay, a client, or both on this router. Configure the role here, then fill in the matching settings page or pages.'));

		s = m.section(form.NamedSection, 'main', 'gogogo', _('Service'));
		s.addremove = false;

		o = s.option(form.Flag, 'enabled', _('Enable'));
		o.default = '0';
		o.rmempty = false;
		o.description = _('Start gogogo at boot and keep it running under procd.');

		o = s.option(form.ListValue, 'role', _('Role'));
		o.value('client', _('Client'));
		o.value('relay', _('Relay'));
		o.value('both', _('Both'));
		o.default = 'client';
		o.rmempty = false;
		o.description = _('Both runs a relay and a client process on this router. Each role uses its own settings section and certificate directory. Switching roles restarts the service.');

		return m.render();
	}
});
