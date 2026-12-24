'use strict';
'require ui';
'require view';

return view.extend({
	render() {
		const pw = document.getElementById('luci_password');
		if (pw) pw.focus();
		return '';
	},

	addFooter() {}
});
