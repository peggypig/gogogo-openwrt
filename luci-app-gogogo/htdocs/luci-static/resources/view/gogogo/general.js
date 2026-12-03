'use strict';
'require view';
'require form';

return view.extend({
	render: function() {
		let m, s, o;

		m = new form.Map('gogogo', _('gogogo'),
			_('One router runs either a relay or a client. Configure the role here, then fill in the matching settings page.'));

		s = m.section(form.NamedSection, 'main', 'gogogo', _('Service'));
		s.addremove = false;

		o = s.option(form.Flag, 'enabled', _('Enable'));
		o.default = '0';
		o.rmempty = false;
		o.description = _('Start gogogo at boot and keep it running under procd.');

		o = s.option(form.ListValue, 'role', _('Role'));
		o.value('client', _('Client'));
		o.value('relay', _('Relay'));
		o.default = 'client';
		o.rmempty = false;
		o.description = _('Switching roles restarts the service and uses only the matching settings section.');

		return m.render();
	}
});
