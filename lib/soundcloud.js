const { requestJson } = require('../includes/services/requestQueue');
async function getData(url) {
    return requestJson(`https://api.phamvandien.xyz/soundcloud?url=${encodeURI(url)}`, {
        service: 'soundcloud',
        label: 'soundcloud:getData'
    });
}

async function search(keywords, limit) {
    return requestJson(`https://api.phamvandien.xyz/soundcloud?search=${encodeURI(keywords)}&limit=${limit || 10}`, {
        service: 'soundcloud',
        label: 'soundcloud:search'
    });
}
module.exports = {
    getData,
    search
}
