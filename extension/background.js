chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: 'https://www.instagram.com/your_activity/interactions/reposts' });
});
