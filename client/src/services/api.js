import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  timeout: 30000,
});

export async function getApiHealth(signal) {
  const { data } = await api.get('/health', { signal });
  return data;
}

export async function registerAccount(details) {
  const { data } = await api.post('/auth/register', details);
  return data;
}

export async function loginAccount(credentials) {
  const { data } = await api.post('/auth/login', credentials);
  return data.user;
}

export async function googleLoginAccount(credentials) {
  const { data } = await api.post('/auth/google', credentials);
  return data;
}

export async function logoutAccount() {
  const { data } = await api.post('/auth/logout');
  return data;
}

export async function getCurrentUser(signal) {
  const { data } = await api.get('/auth/me', { signal });
  return data.user;
}

export async function getAdminSummary(signal) {
  const { data } = await api.get('/admin/summary', { signal });
  return data;
}

export async function getStudyResources(filters, signal) {
  const { data } = await api.get('/study-hub/resources', { params: filters, signal });
  return data.resources;
}

export async function getStudySubjects(signal) {
  const { data } = await api.get('/study-hub/subjects', { signal });
  return data.subjects;
}

export async function uploadStudyResource(formData, onUploadProgress) {
  const { data } = await api.post('/study-hub/resources', formData, { onUploadProgress });
  return data.resource;
}

export async function setStudyResourceBookmark(resourceId, bookmarked) {
  const method = bookmarked ? 'put' : 'delete';
  const { data } = await api[method](`/study-hub/resources/${resourceId}/bookmark`);
  return data.bookmarked;
}

export async function downloadStudyResource(resourceId) {
  const { data, headers } = await api.get(`/study-hub/resources/${resourceId}/download`, {
    responseType: 'blob',
  });
  const disposition = headers['content-disposition'] || '';
  const encodedName = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const plainName = disposition.match(/filename="?([^";]+)"?/i)?.[1];
  const fileName = encodedName
    ? decodeURIComponent(encodedName)
    : plainName || 'study-resource';
  return { blob: data, fileName };
}

export async function getAssignmentSubjects(signal) {
  const { data } = await api.get('/assignments/subjects', { signal });
  return data.subjects;
}

export async function getAssignments(filters, signal) {
  const { data } = await api.get('/assignments', { params: filters, signal });
  return data.assignments;
}

export async function createAssignment(details) {
  const { data } = await api.post('/assignments', details);
  return data.assignment;
}

export async function updateAssignment(assignmentId, details) {
  const { data } = await api.put(`/assignments/${assignmentId}`, details);
  return data.assignment;
}

export async function deleteAssignment(assignmentId) {
  const { data } = await api.delete(`/assignments/${assignmentId}`);
  return data;
}

export async function setAssignmentCompletion(assignmentId, completed) {
  const { data } = await api.put(`/assignments/${assignmentId}/completion`, { completed });
  return data.assignment;
}

export async function getEvents(status, signal) {
  const { data } = await api.get('/events', { params: { status }, signal });
  return data.events;
}

export async function createEvent(details) {
  const { data } = await api.post('/events', details);
  return data.event;
}

export async function updateEvent(eventId, details) {
  const { data } = await api.put(`/events/${eventId}`, details);
  return data.event;
}

export async function deleteEvent(eventId) {
  const { data } = await api.delete(`/events/${eventId}`);
  return data;
}

export async function setEventRegistration(eventId, registered) {
  const { data } = await api.put(`/events/${eventId}/registration`, { registered });
  return data.event;
}

export async function getEventPolls(signal) {
  const { data } = await api.get('/events/polls', { signal });
  return data.polls;
}

export async function createEventPoll(details) {
  const { data } = await api.post('/events/polls', details);
  return data.poll;
}

export async function voteInEventPoll(pollId, optionId) {
  const { data } = await api.post(`/events/polls/${pollId}/votes`, { optionId });
  return data.poll;
}

export async function getAnnouncements(signal) {
  const { data } = await api.get('/announcements', { signal });
  return data.announcements;
}

export async function createAnnouncement(details) {
  const { data } = await api.post('/announcements', details);
  return data.announcement;
}

export async function updateAnnouncement(announcementId, details) {
  const { data } = await api.put(`/announcements/${announcementId}`, details);
  return data.announcement;
}

export async function deleteAnnouncement(announcementId) {
  const { data } = await api.delete(`/announcements/${announcementId}`);
  return data;
}

export async function getGalleryPhotos(signal) {
  const { data } = await api.get('/gallery', { signal });
  return data.photos;
}

export async function uploadGalleryPhoto(formData) {
  const { data } = await api.post('/gallery', formData);
  return data.photo;
}

export async function reportContent(details) {
  const { data } = await api.post('/reports', details);
  return data.report;
}

export async function deleteGalleryPhoto(photoId) {
  const { data } = await api.delete(`/gallery/${photoId}`);
  return data;
}

export async function getDiscussionPosts(filters, signal) {
  const { data } = await api.get('/discussions', { params: filters, signal });
  return data.posts;
}

export async function createDiscussionPost(details) {
  const { data } = await api.post('/discussions', details);
  return data.post;
}

export async function createDiscussionReply(postId, body) {
  const { data } = await api.post(`/discussions/${postId}/replies`, { body });
  return data.reply;
}

export async function setDiscussionReaction(postId, reacted) {
  const { data } = await api.put(`/discussions/${postId}/reaction`, { reacted });
  return data;
}

export async function deleteDiscussionPost(postId) {
  const { data } = await api.delete(`/discussions/${postId}`);
  return data;
}

export async function getClassmates(query, signal) {
  const { data } = await api.get('/classmates', { params: { q: query }, signal });
  return data.classmates;
}

export async function getMyProfile(signal) {
  const { data } = await api.get('/classmates/profile', { signal });
  return data.profile;
}

export async function updateMyProfile(profile) {
  const { data } = await api.put('/classmates/profile', profile);
  return data.profile;
}

export async function getPlacementResources(category, signal) {
  const { data } = await api.get('/placement', { params: category ? { category } : {}, signal });
  return data.resources;
}

export async function createPlacementResource(details) {
  const { data } = await api.post('/placement', details);
  return data.resource;
}

export async function updatePlacementResource(resourceId, details) {
  const { data } = await api.put(`/placement/${resourceId}`, details);
  return data.resource;
}

export async function deletePlacementResource(resourceId) {
  const { data } = await api.delete(`/placement/${resourceId}`);
  return data;
}

export async function getAdminUsers(filters, signal) {
  const { data } = await api.get('/admin/users', { params: filters, signal });
  return data.users;
}

export async function setUserApproval(userId, status) {
  const { data } = await api.patch(`/admin/users/${userId}/approval`, { status });
  return data.user;
}

export async function getAdminContent(signal) {
  const { data } = await api.get('/admin/content', { signal });
  return data;
}

export async function getAdminReports(status, signal) {
  const { data } = await api.get('/admin/reports', { params: { status }, signal });
  return data.reports;
}

export async function reviewAdminReport(reportId, decision) {
  const { data } = await api.patch(`/admin/reports/${reportId}`, { decision });
  return data.report;
}

export async function getDashboardOverview(signal) {
  const { data } = await api.get('/dashboard', { signal });
  return data;
}

export async function deleteAdminContent(type, id) {
  const endpoints = {
    assignment: `/assignments/${id}`,
    event: `/events/${id}`,
    poll: `/events/polls/${id}`,
    resource: `/study-hub/resources/${id}`,
    photo: `/gallery/${id}`,
    discussion: `/discussions/${id}`,
    placement: `/placement/${id}`,
  };
  if (!endpoints[type]) throw new Error('Unsupported admin content type.');
  const { data } = await api.delete(endpoints[type]);
  return data;
}
