'use strict';
'require view';
'require fs';
'require rpc';
'require uci';
'require ui';

const STATUS_PATH = '/var/run/gogogo/status.json';
const STATUS_SCHEMA = 1;
const POLL_INTERVAL = 5;

const callServiceList = rpc.declare({
	object: 'service',
	method: 'list',
	params: [ 'name' ],
	expect: { '': {} }
});

function getServiceInfo() {
	return L.resolveDefault(callServiceList('gogogo'), {}).then(function(res) {
		const raw = (res.gogogo && res.gogogo.instances) || {};
		const instances = {};
		let running = 0;

		Object.keys(raw).forEach(function(name) {
			const inst = raw[name] || {};
			instances[name] = {
				running: !!inst.running,
				pid: inst.pid != null ? inst.pid : null
			};
			if (instances[name].running)
				running++;
		});

		return {
			running: running > 0,
			instances: instances
		};
	});
}

function readStatus() {
	return L.resolveDefault(fs.read(STATUS_PATH), null).then(function(raw) {
		if (raw == null)
			return null;

		try {
			return JSON.parse(raw);
		}
		catch (err) {
			return { error: err.message };
		}
	});
}

function formatTime(value) {
	if (!value)
		return '-';

	const date = new Date(value);
	return isNaN(date.getTime()) ? value : date.toLocaleString();
}

function formatDirect(value) {
	if (value === 'auto')
		return _('Automatic');

	if (value === 'off')
		return _('Off');

	return value || '-';
}

function getList(option) {
	const value = uci.get('gogogo', 'client', option);
	return Array.isArray(value) ? value : (value ? [ value ] : []);
}

function renderBadge(running) {
	return E('strong', {
		style: 'color:%s'.format(running ? 'green' : 'red')
	}, running ? _('Running') : _('Stopped'));
}

function renderInstances(service, names) {
	return E('span', {}, names.map(function(name) {
		const inst = service.instances[name];

		if (!inst || !inst.running)
			return '%s (%s)'.format(name, _('Stopped'));

		return '%s (PID %s)'.format(name, inst.pid != null ? inst.pid : '-');
	}).join(', '));
}

function renderStateBadge(service, names) {
	let running = 0;

	names.forEach(function(name) {
		const inst = service.instances[name];
		if (inst && inst.running)
			running++;
	});

	if (running === names.length)
		return renderBadge(true);

	if (running > 0)
		return E('strong', { style: 'color:orange' }, _('Partially running'));

	return renderBadge(false);
}

function roleLabel(role) {
	if (role === 'relay')
		return _('Relay');

	if (role === 'both')
		return _('Both');

	return _('Client');
}

function configuredRole() {
	const role = uci.get('gogogo', 'main', 'role') || 'client';

	return (role === 'relay' || role === 'both') ? role : 'client';
}

function renderInfoRow(label, value) {
	return E('tr', { class: 'tr' }, [
		E('td', { class: 'td', style: 'width:30%' }, E('strong', {}, label)),
		E('td', { class: 'td' }, value)
	]);
}

function renderClients(clients) {
	if (!clients || !clients.length) {
		return E('p', {}, _('No clients are currently registered.'));
	}

	const rows = clients.map(function(client) {
		const name = E('td', { class: 'td' }, client.name || '-');

		if (client.serial)
			name.appendChild(E('div', { style: 'opacity:0.6;font-size:90%' }, client.serial));

		return E('tr', { class: 'tr' }, [
			name,
			E('td', { class: 'td' }, client.remote || '-'),
			E('td', { class: 'td' }, formatTime(client.connected_at)),
			E('td', { class: 'td' }, String(client.streams || 0)),
			E('td', { class: 'td' }, (client.services && client.services.length)
				? client.services.join(', ') : '-')
		]);
	});

	return E('table', { class: 'table' }, [
		E('tr', { class: 'tr table-titles' }, [
			E('th', { class: 'th' }, _('Client')),
			E('th', { class: 'th' }, _('Remote address')),
			E('th', { class: 'th' }, _('Connected at')),
			E('th', { class: 'th' }, _('Streams')),
			E('th', { class: 'th' }, _('Exposed services'))
		])
	].concat(rows));
}

function renderRelayStatus(status, relay) {
	const parts = [];
	const runningPid = relay && relay.running ? relay.pid : null;
	const stale = status && !status.error && runningPid != null && status.pid != null &&
		String(status.pid) !== String(runningPid);

	parts.push(E('h3', {}, _('Relay status')));

	if (!status) {
		parts.push(E('p', {}, _('No status snapshot is available. The relay may still be starting, or it may have failed to start.')));
		return parts;
	}

	if (status.error) {
		parts.push(E('p', { style: 'color:red' }, _('Unable to parse the status snapshot: %s').format(status.error)));
		return parts;
	}

	if (status.schema !== STATUS_SCHEMA) {
		parts.push(E('p', { style: 'color:red' }, _('Unsupported status snapshot schema: %s').format(status.schema)));
		return parts;
	}

	const info = E('table', { class: 'table' }, [
		renderInfoRow(_('Listen address'), status.listen || '-'),
		renderInfoRow(_('Direct mode'), formatDirect(status.direct)),
		renderInfoRow(_('Started at'), formatTime(status.started_at)),
		renderInfoRow(_('Snapshot written'), formatTime(status.updated_at))
	]);

	parts.push(info);

	if (!relay || !relay.running) {
		parts.push(E('p', { style: 'color:red' }, _('The relay is not running. The snapshot below may be left over from a previous run.')));
	}
	else if (stale) {
		parts.push(E('p', { style: 'color:red' }, _('This snapshot was written by PID %s, but the running relay is PID %s. It is stale.').format(status.pid, runningPid)));
	}

	parts.push(E('p', { style: 'opacity:0.7' }, _('The snapshot time is the last time the relay wrote the file; it is not a heartbeat.')));
	parts.push(E('h3', {}, _('Online clients')));
	parts.push(renderClients(status.clients));

	return parts;
}

function renderClientConfig(service) {
	const exposes = getList('expose');
	const forwards = getList('forward');
	const client = service.instances.client;

	const parts = [
		E('h3', {}, _('Client status'))
	];

	if (!client || !client.running)
		parts.push(E('p', { style: 'color:red' }, _('The client is not running. Check its configuration and the logs.')));

	parts.push(E('p', {}, _('The client does not write a status file. Connection state and relay-side stream counts are only visible on the relay.')));
	parts.push(E('h3', {}, _('Configured exposed services')));
	if (exposes.length) {
		parts.push(E('ul', {}, exposes.map(function(item) {
			return E('li', {}, item);
		})));
	}
	else {
		parts.push(E('p', {}, _('No services are exposed.')));
	}

	parts.push(E('h3', {}, _('Configured local forwards')));
	if (forwards.length) {
		parts.push(E('ul', {}, forwards.map(function(item) {
			return E('li', {}, item);
		})));
	}
	else {
		parts.push(E('p', {}, _('No local forwards are configured.')));
	}

	parts.push(E('p', { style: 'opacity:0.7' }, _('Use the Logs page to check reconnect and authentication errors.')));

	return parts;
}

function renderStatusView(role, status, service) {
	const names = role === 'both' ? [ 'relay', 'client' ] : [ role ];
	const parts = [
		E('h3', {}, _('Service')),
		E('table', { class: 'table' }, [
			renderInfoRow(_('Role'), roleLabel(role)),
			renderInfoRow(_('State'), renderStateBadge(service, names)),
			renderInfoRow(_('Instances'), renderInstances(service, names))
		])
	];

	if (role === 'relay' || role === 'both')
		parts.push(E('div', {}, renderRelayStatus(status, service.instances.relay)));

	if (role === 'client' || role === 'both')
		parts.push(E('div', {}, renderClientConfig(service)));

	return parts;
}

return view.extend({
	load: function() {
		return Promise.all([
			uci.load('gogogo'),
			readStatus(),
			getServiceInfo()
		]);
	},

	render: function(data) {
		const container = E('div', { id: 'gogogo-overview' });

		const role = configuredRole();
		container.replaceChildren.apply(container, renderStatusView(role, data[1], data[2]));

		function refresh() {
			if (!document.contains(container)) {
				L.Poll.remove(refresh);
				return Promise.resolve();
			}

			return Promise.all([ readStatus(), getServiceInfo() ]).then(function(result) {
				container.replaceChildren.apply(container,
					renderStatusView(configuredRole(), result[0], result[1]));
			});
		}

		function restartService(ev) {
			ev.preventDefault();

			return fs.exec('/etc/init.d/gogogo', [ 'restart' ]).then(function(res) {
				if (res.code !== 0)
					throw new Error(res.stderr || res.stdout || _('Unknown error'));

				ui.addNotification(null, E('p', {}, _('The gogogo service was restarted.')), 'info');
				window.setTimeout(refresh, 1000);
			}).catch(function(err) {
				ui.addNotification(null, E('p', {}, _('Unable to restart the service: %s').format(err.message)), 'error');
			});
		}

		L.Poll.add(refresh, POLL_INTERVAL);

		return E('div', {}, [
			E('h2', {}, _('gogogo Overview')),
			E('div', { style: 'margin-bottom:1em' }, [
				E('button', {
					class: 'cbi-button cbi-button-neutral',
					type: 'button',
					click: restartService
				}, _('Restart service')),
				' ',
				E('button', {
					class: 'cbi-button cbi-button-neutral',
					type: 'button',
					click: function(ev) { ev.preventDefault(); refresh(); }
				}, _('Refresh'))
			]),
			E('p', { style: 'opacity:0.7' }, _('Changes saved on the settings pages are applied automatically. Use the restart button if the service did not pick them up.')),
			container
		]);
	}
});
