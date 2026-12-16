import m from "mithril";
import { API_BASE_URL } from "../config";

function isValidProject(project) {
  return (
    project != null &&
    typeof project === "object" &&
    (typeof project.id === "string" || typeof project.id === "number") &&
    typeof project.name === "string"
  );
}

const TrackedProjects = {
  list: [],
  // Which tab is shown: false = active projects, true = archived. load()
  // defaults to this, so reloads after a mutation stay on the current tab.
  archived: false,

  load(archived = TrackedProjects.archived) {
    TrackedProjects.archived = archived;
    const query = archived ? "?archived=true" : "";
    return m
      .request({ method: "GET", url: `${API_BASE_URL}/projects${query}`, withCredentials: true })
      .then((response) => {
        if (!Array.isArray(response) || !response.every(isValidProject)) {
          throw new Error("Invalid projects response from API");
        }
        TrackedProjects.list = response;
      });
  },

  // Create a project with its configured set of available statuses
  // (projectStatusIds). A new project is always active, so reload the active
  // list — the POST response isn't trusted as the source of truth; load()
  // re-validates it.
  create({ name, description, projectStatusIds }) {
    return m
      .request({
        method: "POST",
        url: `${API_BASE_URL}/projects`,
        withCredentials: true,
        body: { name, description, projectStatusIds },
      })
      .then(() => TrackedProjects.load(false));
  },

  // Change a project's current status (one of its available statuses), then
  // reload the current tab so the row reflects the new current status. The
  // backend records the change in the Project Status Log as a side effect.
  changeStatus(projectId, projectStatusId) {
    return m
      .request({
        method: "PATCH",
        url: `${API_BASE_URL}/projects/${projectId}/status`,
        withCredentials: true,
        body: { projectStatusId },
      })
      .then(() => TrackedProjects.load());
  },

  // Permanently delete a project (and its status history), then reload the
  // current tab so it disappears from the list.
  remove(projectId) {
    return m
      .request({
        method: "DELETE",
        url: `${API_BASE_URL}/projects/${projectId}`,
        withCredentials: true,
      })
      .then(() => TrackedProjects.load());
  },

  // Soft-archive a project, then reload the current tab (it leaves the active
  // list).
  archive(projectId) {
    return m
      .request({
        method: "PATCH",
        url: `${API_BASE_URL}/projects/${projectId}/archive`,
        withCredentials: true,
      })
      .then(() => TrackedProjects.load());
  },

  // Restore an archived project, then reload the current tab (it leaves the
  // archived list).
  unarchive(projectId) {
    return m
      .request({
        method: "PATCH",
        url: `${API_BASE_URL}/projects/${projectId}/unarchive`,
        withCredentials: true,
      })
      .then(() => TrackedProjects.load());
  },
};

export default TrackedProjects;
