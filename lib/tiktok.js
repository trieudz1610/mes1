const { requestJson } = require('../includes/services/requestQueue');
const searchVideo = async (keywords) => {
  return requestJson(`https://api.phamvandien.xyz/tiktok?search=${encodeURI(keywords)}`, {
    service: 'tiktok',
    label: 'tiktok:searchVideo'
  });
};

const getData = async (url) => {
  return requestJson(`https://api.phamvandien.xyz/tiktok?url=${url}`, {
    service: 'tiktok',
    label: 'tiktok:getData'
  });
};
const getInfoUser = async (username) => {
  return requestJson(`https://api.phamvandien.xyz/tiktok?username=${username}`, {
    service: 'tiktok',
    label: 'tiktok:getInfoUser'
  });
}

module.exports = {
  getData,
  searchVideo,
  getInfoUser
}
