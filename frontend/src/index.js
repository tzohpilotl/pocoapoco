import m from "mithril";
import Session from "./models/session";
import TrackedProjects from "./models/trackedProjects";
import ProjectStatuses from "./models/projectStatuses";
import { moveItem } from "./lib/reorder";

// A project's set of available statuses is capped at 6 — the size of the
// status catalog (see DESIGN.org, "Configurable status sets per project").
const MAX_STATUSES = 6;

// Google's branded "G" mark — same asset tempo-app uses on its login button,
// so the sign-in affordance reads identically across the suite.
const googleIcon = () =>
  m.trust(
    '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">' +
      '<path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z"/>' +
      '<path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"/>' +
      '<path fill="#FBBC05" d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z"/>' +
      '<path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 6.29C4.672 4.163 6.656 3.58 9 3.58z"/>' +
      "</svg>",
  );

// Full-screen signed-out view, mirroring tempo-app's LoginPage: ambient grid,
// a glow orb behind a centered card with the logo, tagline, a branded
// "Continue with Google" button, and fine print. Rendered on its own (no app
// chrome) exactly like tempo's standalone /login route. Sign-in is a plain
// link to the backend OAuth endpoint, since it's a full-page redirect.
const LoginView = {
  view() {
    return m("div", { class: "loginRoot" }, [
      m("div", { class: "loginGrid", "aria-hidden": "true" }),
      m("div", { class: "loginOrb", "aria-hidden": "true" }),
      m("main", { class: "loginCard" }, [
        m("div", { class: "loginLogo" }, [
          m("span", { class: "loginLogoMark" }, "◈"),
          m("span", { class: "loginLogoText" }, "pocoapoco"),
        ]),
        m("p", { class: "loginTagline" }, [
          "Track every application.",
          m("br"),
          "Know where each one stands.",
        ]),
        m("a", { class: "loginGoogleBtn", href: Session.loginUrl() }, [
          googleIcon(),
          "Continue with Google",
        ]),
        m("p", { class: "loginFine" }, "Sign in with your Google account. Nothing else required."),
      ]),
    ]);
  },
};

// Create-project form (name, description, available statuses) — a closure
// component so each open/close cycle starts with fresh local field state. The
// status field is a single drag-to-reorder list over the catalog: each row has
// a checkbox (is this status available to the project?) and its position in the
// list is the pipeline order. The selected ids are sent in that order, so the
// pills (and the project's initial current status, the first) follow it. POSTs
// via TrackedProjects.create(), which reloads the list, then calls ondone().
function NewProjectForm() {
  let name = "";
  let description = "";
  // Ids of the statuses selected as available to the project.
  let selected = new Set();
  // Catalog status ids in the user-arranged display order. Lazily seeded from
  // the catalog (in its loaded order) on first render.
  let order = [];
  // Index of the row currently being dragged, or null.
  let dragIndex = null;
  let submitting = false;
  let error = null;

  function reset() {
    name = "";
    description = "";
    selected = new Set();
    order = [];
    dragIndex = null;
    submitting = false;
    error = null;
  }

  function toggle(id) {
    if (selected.has(id)) {
      selected.delete(id);
    } else if (selected.size < MAX_STATUSES) {
      selected.add(id);
    }
  }

  const canSubmit = () =>
    name.trim() !== "" && selected.size >= 1 && selected.size <= MAX_STATUSES && !submitting;

  return {
    view(vnode) {
      const { ondone, oncancel } = vnode.attrs;
      // Seed / top up the order with any catalog ids not yet in it (statuses
      // load before the form can open, but stay resilient if that changes).
      if (order.length !== ProjectStatuses.list.length) {
        // A freshly opened form (nothing seeded yet) starts with every status
        // ticked; statuses that show up later are left for the user to opt into.
        const firstSeed = order.length === 0;
        const known = new Set(order);
        for (const status of ProjectStatuses.list) {
          if (!known.has(status.id)) {
            order.push(status.id);
            if (firstSeed && selected.size < MAX_STATUSES) selected.add(status.id);
          }
        }
      }
      const byId = new Map(ProjectStatuses.list.map((s) => [s.id, s]));

      return m(
        "form",
        {
          class: "newProject card",
          onsubmit(e) {
            e.preventDefault();
            if (!canSubmit()) return;
            submitting = true;
            error = null;
            // Selected ids in the user-arranged order — this is the pipeline.
            const projectStatusIds = order.filter((id) => selected.has(id));
            TrackedProjects.create({
              name: name.trim(),
              description: description.trim() || undefined,
              projectStatusIds,
            })
              .then(() => {
                reset();
                ondone();
              })
              .catch(() => {
                submitting = false;
                error = "Couldn't create the project. Please try again.";
                m.redraw();
              });
          },
        },
        [
          m("div", { class: "field" }, [
            m("label", { class: "fieldLabel", for: "np-name" }, "Name"),
            m("input", {
              id: "np-name",
              class: "input",
              type: "text",
              value: name,
              placeholder: "e.g. Acme Corp — Backend Engineer",
              oninput: (e) => {
                name = e.target.value;
              },
            }),
          ]),
          m("div", { class: "field" }, [
            m("label", { class: "fieldLabel", for: "np-desc" }, "Description"),
            m("input", {
              id: "np-desc",
              class: "input",
              type: "text",
              value: description,
              placeholder: "optional",
              oninput: (e) => {
                description = e.target.value;
              },
            }),
          ]),
          m("div", { class: "field" }, [
            m(
              "span",
              { class: "fieldLabel" },
              `Available statuses (${selected.size}/${MAX_STATUSES}) — drag to order`
            ),
            m(
              "ul",
              { class: "statusChoices" },
              order.map((id, index) => {
                const status = byId.get(id);
                if (!status) return null;
                const isSelected = selected.has(id);
                const atLimit = !isSelected && selected.size >= MAX_STATUSES;
                const classes = ["statusChoice reorderable"];
                if (atLimit) classes.push("disabled");
                if (dragIndex === index) classes.push("dragging");
                return m(
                  "li",
                  {
                    key: id,
                    draggable: true,
                    ondragstart(e) {
                      dragIndex = index;
                      e.dataTransfer.effectAllowed = "move";
                    },
                    ondragover(e) {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                    },
                    ondrop(e) {
                      e.preventDefault();
                      if (dragIndex !== null && dragIndex !== index) {
                        order = moveItem(order, dragIndex, index);
                      }
                      dragIndex = null;
                    },
                    ondragend() {
                      dragIndex = null;
                    },
                  },
                  [
                    m("span", { class: "dragHandle", "aria-hidden": "true" }, "⠿"),
                    m("label", { class: classes.join(" ") }, [
                      m("input", {
                        type: "checkbox",
                        checked: isSelected,
                        disabled: atLimit,
                        onchange: () => toggle(id),
                      }),
                      m("span", status.name),
                      isSelected
                        ? m("span", { class: "orderBadge" }, order.filter((x) => selected.has(x)).indexOf(id) + 1)
                        : null,
                    ]),
                  ]
                );
              })
            ),
          ]),
          error ? m("p", { class: "formError" }, error) : null,
          m("div", { class: "formActions" }, [
            m(
              "button",
              { type: "submit", class: "btn btn-primary", disabled: !canSubmit() },
              submitting ? "Adding…" : "Track project"
            ),
            m(
              "button",
              {
                type: "button",
                class: "btn btn-secondary",
                onclick() {
                  reset();
                  oncancel();
                },
              },
              "Cancel"
            ),
          ]),
        ]
      );
    },
  };
}

// Per-project current-status picker: an exclusive (radio) list over the
// project's own available statuses, seeded with the current one. A closure
// component so each open starts with its own local selection. PATCHes via
// TrackedProjects.changeStatus() (which logs the change and reloads).
function ChangeStatusForm() {
  // Id of the radio-selected status. Seeded from the current status on init.
  let selected = null;
  let submitting = false;
  let error = null;

  return {
    oninit(vnode) {
      selected = vnode.attrs.currentStatusId ?? null;
    },

    view(vnode) {
      const { projectId, statuses, ondone, oncancel } = vnode.attrs;
      const canSubmit = () => selected != null && !submitting;
      return m("div", { class: "statusConfig card" }, [
        m("p", { class: "fieldLabel" }, "Current status"),
        m(
          "ul",
          { class: "statusChoices" },
          statuses.map((status) =>
            m("li", { key: status.id }, [
              m("label", { class: "statusChoice" }, [
                m("input", {
                  type: "radio",
                  name: `cs-${projectId}`,
                  checked: selected === status.id,
                  onchange: () => {
                    selected = status.id;
                  },
                }),
                m("span", status.name),
              ]),
            ])
          )
        ),
        error ? m("p", { class: "formError" }, error) : null,
        m("div", { class: "formActions" }, [
          m(
            "button",
            {
              type: "button",
              class: "btn btn-primary",
              disabled: !canSubmit(),
              onclick() {
                if (!canSubmit()) return;
                submitting = true;
                error = null;
                TrackedProjects.changeStatus(projectId, selected)
                  .then(() => ondone())
                  .catch(() => {
                    submitting = false;
                    error = "Couldn't change the status. Please try again.";
                    m.redraw();
                  });
              },
            },
            submitting ? "Saving…" : "Save status"
          ),
          m(
            "button",
            { type: "button", class: "btn btn-secondary", onclick: () => oncancel() },
            "Cancel"
          ),
        ]),
      ]);
    },
  };
}

const AppView = {
  creating: false,
  // Id of the project whose current status is being changed, or null.
  changingStatus: null,

  view() {
    return [
      m("div", { class: "topBar" }, [
        m("span", { class: "logoMark" }, "◈"),
        m("span", { class: "logoText" }, "pocoapoco"),
        m("span", { class: "spacer" }),
        m("span", { class: "account" }, [
          m("span", { class: "accountEmail" }, Session.current.email),
          m("button", { class: "linkButton", onclick: () => Session.logout() }, "Sign out"),
        ]),
      ]),
      m("main", { class: "page" }, [
        m("div", { class: "header" }, [
          m("h1", { class: "title" }, "Projects"),
          m("span", { class: "count" }, TrackedProjects.list.length),
          m("span", { class: "spacer" }),
          AppView.creating
            ? null
            : m(
                "button",
                {
                  class: "btn btn-primary",
                  onclick() {
                    AppView.creating = true;
                  },
                },
                "+ New project"
              ),
        ]),
        AppView.creating
          ? m(NewProjectForm, {
              ondone() {
                AppView.creating = false;
              },
              oncancel() {
                AppView.creating = false;
              },
            })
          : null,
        TrackedProjects.list.length === 0
          ? m("div", { class: "empty" }, "nothing tracked yet")
          : m(
              "ul",
              { class: "list" },
              TrackedProjects.list.map((project) => {
                const available = project.availableStatuses || [];
                return m("li", { class: "projectItem", key: project.id }, [
                  m("div", { class: "projectRow" }, [
                    m("div", { class: "cardMain" }, [
                      m("span", { class: "projectName" }, project.name),
                      project.description
                        ? m("span", { class: "projectDesc" }, project.description)
                        : null,
                      // The statuses available to this project (its set), with
                      // visited ones (passed through or current) highlighted.
                      available.length
                        ? m(
                            "span",
                            { class: "statusSet" },
                            available.map((s) => {
                              const visited = (project.visitedStatusIds || []).includes(s.id);
                              // Visited (passed-through/current) statuses use the
                              // theme's accent; not-yet-reached ones stay neutral.
                              return m(
                                "span",
                                {
                                  class: visited ? "pill pill-accent" : "pill pill-neutral",
                                  key: s.id,
                                },
                                s.name
                              );
                            })
                          )
                        : null,
                    ]),
                    m("span", { class: "spacer" }),
                    // The current status lives in the button label (no separate
                    // pill): "Change <status> status".
                    m(
                      "button",
                      {
                        class: "btn btn-secondary",
                        onclick() {
                          AppView.changingStatus =
                            AppView.changingStatus === project.id ? null : project.id;
                        },
                      },
                      AppView.changingStatus === project.id
                        ? "Close"
                        : project.projectStatus
                          ? `Change ${project.projectStatus.name} status`
                          : "Change status"
                    ),
                    m(
                      "button",
                      {
                        class: "btn btn-secondary",
                        onclick() {
                          if (!window.confirm(`Delete "${project.name}"? This can't be undone.`)) {
                            return;
                          }
                          if (AppView.changingStatus === project.id) AppView.changingStatus = null;
                          TrackedProjects.remove(project.id).catch(() => {
                            window.alert("Couldn't delete the project. Please try again.");
                          });
                        },
                      },
                      "Delete"
                    ),
                  ]),
                  AppView.changingStatus === project.id
                    ? m(ChangeStatusForm, {
                        projectId: project.id,
                        statuses: available,
                        currentStatusId: project.projectStatusId,
                        ondone() {
                          AppView.changingStatus = null;
                        },
                        oncancel() {
                          AppView.changingStatus = null;
                        },
                      })
                    : null,
                ]);
              })
            ),
      ]),
    ];
  },
};

const App = {
  // Guards against a flash of the login screen before /auth/me resolves —
  // same intent as tempo-app's LoginPage returning null while `loading`.
  ready: false,

  oninit() {
    Session.load()
      .then(() => {
        if (Session.isAuthenticated) {
          return Promise.all([TrackedProjects.load(), ProjectStatuses.load()]);
        }
      })
      .finally(() => {
        App.ready = true;
        m.redraw();
      });
  },

  view() {
    if (!App.ready) {
      return null;
    }
    return Session.isAuthenticated ? m(AppView) : m(LoginView);
  },
};

m.mount(document.getElementById("app"), App);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js");
  });
}
