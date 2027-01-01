import React, { useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import "./App.css";

function getLocalDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const today = getLocalDate();

const pages = [
  ["dashboard", "Mwanzo"],
  ["members", "Washirika"],
  ["visitors", "Wageni"],
  ["departments", "Idara"],
  ["attendance", "Mahudhurio"],
  ["events", "Matukio"],
  ["sms", "SMS"],
  ["reports", "Ripoti"]
];

const serviceTypes = [
  "JUMATANO", "IJUMAA", "MKESHA", "JUMAPILI",
  "IBADA KUU", "MAOMBI", "MAFUNDISHO YA BIBLIA",
  "IBADA NYINGINE"
];

const absenceReasons = [
  "Ugonjwa",
  "Safari",
  "Dharura ya kifamilia",
  "Majukumu ya kikazi",
  "Ruhusa maalumu",
  "Sababu nyingine"
];

const configs = {
  members: {
    table: "members",
    title: "Washirika",
    fields: [
      ["full_name", "Jina kamili", "text"],
      ["member_number", "Namba ya mshirika", "text"],
      ["phone", "Simu", "text"],
      ["gender", "Jinsia", "select", ["ME", "KE"]],
      ["date_of_birth", "Tarehe ya kuzaliwa", "date"],
      ["residence", "Makazi", "text"],
      ["marital_status", "Hali ya ndoa", "text"],
      ["church_service", "Huduma kanisani", "text"],
      ["joined_on", "Tarehe ya kujiunga", "date"],
      ["position", "Wadhifa", "text"]
    ]
  },
  visitors: {
    table: "visitors",
    title: "Wageni",
    fields: [
      ["full_name", "Jina kamili", "text"],
      ["phone", "Simu", "text"],
      ["residence", "Makazi", "text"],
      ["visit_date", "Tarehe ya kutembelea", "date"],
      ["notes", "Maelezo", "textarea"]
    ]
  },
  departments: {
    table: "departments",
    title: "Idara",
    fields: [
      ["name", "Jina la idara", "text"],
      ["description", "Maelezo", "textarea"],
      ["is_active", "Hali ya idara", "select", ["true", "false"]]
    ]
  },
  events: {
    table: "church_events",
    title: "Matukio",
    fields: [
      ["event_name", "Jina la tukio", "text"],
      ["event_date", "Tarehe ya tukio", "date"],
      ["description", "Maelezo ya tukio", "textarea"]
    ]
  }
};

const empty = {
  members: {
    full_name: "",
    member_number: "",
    phone: "",
    gender: "ME",
    date_of_birth: "",
    residence: "",
    marital_status: "",
    church_service: "",
    joined_on: today,
    position: ""
  },
  visitors: {
    full_name: "",
    phone: "",
    residence: "",
    visit_date: today,
    notes: ""
  },
  departments: {
    name: "",
    description: "",
    is_active: "true"
  },
  events: {
    event_name: "",
    event_date: today,
    description: ""
  }
};

function pdfText(value) {
  return String(value ?? "—")
    .replace(/[—–]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\u00a0/g, " ")
    .replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "");
}

function normalizeSmsStatus(value) {
  const status = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  if ([
    "delivered", "delivery_success", "success_delivered",
    "successful_delivery", "received", "imefika", "imewasilishwa"
  ].includes(status)) return "delivered";

  if ([
    "failed", "failure", "undelivered", "rejected", "expired",
    "delivery_failed", "not_delivered", "imeshindwa"
  ].includes(status)) return "failed";

  if ([
    "sent", "submitted", "accepted", "queued", "sending",
    "processing", "pending", "scheduled", "enroute", "in_progress"
  ].includes(status)) return "sent";

  return "unknown";
}

function getSmsStatusLabel(value) {
  const status = normalizeSmsStatus(value);
  if (status === "delivered") return "IMEFIKA — IMETHIBITISHWA";
  if (status === "failed") return "IMESHINDWA KUFIKA";
  if (status === "sent") return "IMETUMWA — HAIJATHIBITISHWA KUFIKA";
  return "HAIJATHIBITISHWA";
}

function getSmsStatusColor(value) {
  const status = normalizeSmsStatus(value);
  if (status === "delivered") return "#15803d";
  if (status === "failed") return "#b91c1c";
  if (status === "sent") return "#b45309";
  return "#64748b";
}

export default function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [tab, setTab] = useState("dashboard");
  const [rows, setRows] = useState({});
  const [draft, setDraft] = useState({});
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");

  const [memberStatusFilter, setMemberStatusFilter] = useState("active");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [smsBusy, setSmsBusy] = useState(false);
  const [selectedSmsMembers, setSelectedSmsMembers] = useState([]);
  const [smsSearch, setSmsSearch] = useState("");

  const [reportDate, setReportDate] = useState("");
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [selectedDepartmentReportId, setSelectedDepartmentReportId] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordPanel, setShowPasswordPanel] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);

  const [attendanceDate, setAttendanceDate] = useState(today);
  const [attendanceType, setAttendanceType] = useState("JUMAPILI");
  const [attendanceChecks, setAttendanceChecks] = useState({});
  const [attendanceReasons, setAttendanceReasons] = useState({});
  const [attendanceNotes, setAttendanceNotes] = useState({});
  const [attendanceSaving, setAttendanceSaving] = useState(false);

  // Huzuia tiki zilizohifadhiwa kurudi baada ya kuhifadhi.
  const attendanceSkipHydration = useRef(false);

  const [selectedDepartment, setSelectedDepartment] = useState(null);
  const [departmentMemberIds, setDepartmentMemberIds] = useState([]);
  const [departmentSearch, setDepartmentSearch] = useState("");
  const [departmentSaving, setDepartmentSaving] = useState(false);

  const role = profile?.role;
  const pastor = role === "mchungaji";
  const secretary = role === "katibu";

  // KUTHIBITISHA AKAUNTI
  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        console.error("Session error:", error.message);
        return;
      }
      setUser(data.session?.user || null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user || null);
        if (!session) {
          setProfile(null);
          setRows({});
        }
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (user?.id) loadProfile(user.id);
    else setProfile(null);
  }, [user?.id]);

  async function loadProfile(userId) {
    const { data, error } = await supabase
      .from("user_profiles")
      .select("*")
      .eq("id", userId)
      .single();

    if (error) {
      console.error("Profile error:", error.message);
      alert("Imeshindwa kusoma nafasi ya mtumiaji: " + error.message);
      return;
    }
    setProfile(data);
  }

  // KUBADILI PASSWORD
  async function changePassword(e) {
    e.preventDefault();

    if (newPassword.length < 6) {
      alert("Nenosiri jipya liwe na angalau herufi au namba 6.");
      return;
    }

    setPasswordBusy(true);
    const { error } = await supabase.auth.updateUser({
      password: newPassword
    });
    setPasswordBusy(false);

    if (error) {
      alert("Imeshindwa kubadili nenosiri: " + error.message);
      return;
    }

    setNewPassword("");
    setShowNewPassword(false);
    setShowPasswordPanel(false);
    alert("Nenosiri limebadilishwa kikamilifu.");
  }

  // KUSOMA TAARIFA ZA MFUMO
  async function loadData() {
    setLoading(true);

    const tables = [
      ["members", "created_at"],
      ["visitors", "created_at"],
      ["departments", "created_at"],
      ["member_departments", null],
      ["attendance", "created_at"],
      ["church_events", "created_at"],
      ["sms_history", "sent_at"]
    ];

    const results = await Promise.all(
      tables.map(([table, orderColumn]) => {
        let query = supabase.from(table).select("*");
        if (orderColumn) {
          query = query.order(orderColumn, { ascending: false });
        }
        return query;
      })
    );

    const next = {};
    results.forEach((result, index) => {
      const table = tables[index][0];
      if (result.error) {
        console.error("Imeshindwa kusoma " + table, result.error.message);
        next[table] = [];
      } else {
        next[table] = result.data || [];
      }
    });

    setRows(next);
    setLoading(false);
  }

  useEffect(() => {
    if (user && profile) loadData();
  }, [user, profile]);

  // KUJAZA MAHUDHURIO NA SABABU ZILIZOHIFADHIWA
  useEffect(() => {
    if (!Array.isArray(rows.members)) return;

    // Baada ya kuhifadhi, usirudishe tiki za zamani kwenye fomu.
    if (attendanceSkipHydration.current) {
      attendanceSkipHydration.current = false;
      return;
    }

    const checks = {};
    const reasons = {};
    const notes = {};

    rows.members
      .filter(member => member.is_active === true)
      .forEach(member => {
        checks[member.id] = false;
        reasons[member.id] = "";
        notes[member.id] = "";
      });

    (rows.attendance || [])
      .filter(item =>
        item.service_date === attendanceDate &&
        item.service_type === attendanceType
      )
      .forEach(item => {
        checks[item.member_id] = item.attended === true;
        reasons[item.member_id] = item.absence_reason || "";
        notes[item.member_id] = item.absence_notes || "";
      });

    setAttendanceChecks(checks);
    setAttendanceReasons(reasons);
    setAttendanceNotes(notes);
  }, [rows.members, rows.attendance, attendanceDate, attendanceType]);

  function updateAttendanceCheck(memberId, attended) {
    setAttendanceChecks(previous => ({
      ...previous,
      [memberId]: attended
    }));

    if (attended) {
      setAttendanceReasons(previous => ({
        ...previous,
        [memberId]: ""
      }));
      setAttendanceNotes(previous => ({
        ...previous,
        [memberId]: ""
      }));
    }
  }

  // CHAGUA WOTE WALIOHUDHURIA
  function selectAllAttendance() {
    const checks = {};
    const reasons = {};
    const notes = {};

    (rows.members || [])
      .filter(member => member.is_active === true)
      .forEach(member => {
        checks[member.id] = true;
        reasons[member.id] = "";
        notes[member.id] = "";
      });

    setAttendanceChecks(checks);
    setAttendanceReasons(reasons);
    setAttendanceNotes(notes);
  }

  async function login(e) {
    e.preventDefault();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    });
    if (error) alert("Imeshindwa kuingia: " + error.message);
  }

  async function logout() {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    setRows({});
    setShowPasswordPanel(false);
  }

  function startNew() {
    setEditing(null);
    setDraft({ ...empty[tab] });
  }

  function startEdit(row) {
    if (!pastor) {
      alert("Mchungaji pekee ndiye anayeruhusiwa kuhariri taarifa.");
      return;
    }

    setEditing(row.id);
    const values = {};
    configs[tab].fields.forEach(([key]) => {
      values[key] = row[key] ?? "";
    });
    setDraft(values);
  }

  function updateField(key, value) {
    setDraft(previous => ({ ...previous, [key]: value }));
  }

  // KUHIFADHI TAARIFA
  async function saveRecord(e) {
    e.preventDefault();

    if (!pastor && !secretary) {
      alert("Huna ruhusa ya kuhifadhi taarifa.");
      return;
    }

    const config = configs[tab];
    const payload = {};

    config.fields.forEach(([key]) => {
      let value = draft[key];
      if (key === "is_active") {
        value = value === true || value === "true";
      }
      if (value === "") value = null;
      payload[key] = value;
    });

    if (tab === "members" && !editing) payload.is_active = true;

    if (
      (tab === "members" || tab === "visitors") &&
      !payload.full_name
    ) {
      alert("Tafadhali andika jina kamili.");
      return;
    }

    if (tab === "departments" && !payload.name) {
      alert("Tafadhali andika jina la idara.");
      return;
    }

    if (tab === "events" && !payload.event_name) {
      alert("Tafadhali andika jina la tukio.");
      return;
    }

    if (editing && !pastor) {
      alert("Mchungaji pekee ndiye anayeruhusiwa kuhariri.");
      return;
    }

    setLoading(true);
    let result;

    if (editing) {
      result = await supabase
        .from(config.table)
        .update(payload)
        .eq("id", editing);
    } else {
      result = await supabase.from(config.table).insert(payload);
    }

    setLoading(false);

    if (result.error) {
      alert("Hitilafu: " + result.error.message);
      return;
    }

    alert("Taarifa imehifadhiwa kikamilifu.");
    setDraft({});
    setEditing(null);
    await loadData();
  }

  // KUZIMA AU KUFUTA TAARIFA
  async function deleteRecord(id) {
    if (!pastor) {
      alert("Mchungaji pekee ndiye anayeruhusiwa kufanya kitendo hiki.");
      return;
    }

    const config = configs[tab];
    const isDeactivation = tab === "members" || tab === "departments";

    const confirmation = isDeactivation
      ? "Unataka kuzima taarifa hii? Historia yake itabaki na inaweza kurejeshwa."
      : "Una uhakika unataka kufuta taarifa hii?";

    if (!window.confirm(confirmation)) return;

    let result;
    if (isDeactivation) {
      result = await supabase
        .from(config.table)
        .update({ is_active: false })
        .eq("id", id);
    } else {
      result = await supabase
        .from(config.table)
        .delete()
        .eq("id", id);
    }

    if (result.error) {
      alert("Imeshindwa kukamilisha kitendo: " + result.error.message);
      return;
    }

    alert(isDeactivation ? "Taarifa imezimwa." : "Taarifa imefutwa.");
    await loadData();
  }

  // KUREJESHA MSHIRIKA ALIYEZIMWA
  async function restoreMember(id) {
    if (!pastor) {
      alert("Mchungaji pekee ndiye anayeruhusiwa kurejesha mshirika.");
      return;
    }

    if (!window.confirm(
      "Unataka kumrejesha mshirika huyu? Atakuwa mshirika hai tena."
    )) return;

    setLoading(true);
    const { error } = await supabase
      .from("members")
      .update({ is_active: true })
      .eq("id", id);
    setLoading(false);

    if (error) {
      alert("Imeshindwa kurejesha mshirika: " + error.message);
      return;
    }

    setMemberStatusFilter("active");
    alert("Mshirika amerejeshwa kikamilifu.");
    await loadData();
  }

  // IDARA: KUSOMA WASHIRIKA WA IDARA
  async function openDepartmentMembers(department) {
    if (!pastor && !secretary) {
      alert("Huna ruhusa ya kusimamia washirika wa idara.");
      return;
    }

    setLoading(true);
    setDepartmentSearch("");

    const { data, error } = await supabase
      .from("member_departments")
      .select("member_id")
      .eq("department_id", department.id);

    setLoading(false);

    if (error) {
      alert("Imeshindwa kusoma washirika wa idara: " + error.message);
      return;
    }

    setDepartmentMemberIds((data || []).map(item => item.member_id));
    setSelectedDepartment(department);
  }

  function toggleDepartmentMember(memberId) {
    if (
      secretary &&
      !pastor &&
      departmentMemberIds.includes(memberId)
    ) return;

    setDepartmentMemberIds(previous =>
      previous.includes(memberId)
        ? previous.filter(id => id !== memberId)
        : [...previous, memberId]
    );
  }

  function toggleAllDepartmentMembers(members) {
    const allSelected =
      members.length > 0 &&
      members.every(member => departmentMemberIds.includes(member.id));

    if (allSelected) {
      if (secretary && !pastor) return;
      setDepartmentMemberIds(previous =>
        previous.filter(id => !members.some(member => member.id === id))
      );
    } else {
      setDepartmentMemberIds(previous => [
        ...new Set([...previous, ...members.map(member => member.id)])
      ]);
    }
  }

  // KUHIFADHI WASHIRIKA WA IDARA
  async function saveDepartmentMembers() {
    if (!pastor && !secretary) {
      alert("Huna ruhusa ya kusajili washirika kwenye idara.");
      return;
    }

    if (!selectedDepartment || departmentSaving) return;

    setDepartmentSaving(true);
    const departmentId = selectedDepartment.id;

    const { data: existing, error: readError } = await supabase
      .from("member_departments")
      .select("member_id")
      .eq("department_id", departmentId);

    if (readError) {
      setDepartmentSaving(false);
      alert("Imeshindwa kusoma taarifa za idara: " + readError.message);
      return;
    }

    const oldIds = (existing || []).map(item => item.member_id);
    const toAdd = departmentMemberIds.filter(id => !oldIds.includes(id));
    const toRemove = oldIds.filter(id => !departmentMemberIds.includes(id));

    if (toAdd.length > 0) {
      const records = toAdd.map(memberId => ({
        member_id: memberId,
        department_id: departmentId
      }));

      const { error } = await supabase
        .from("member_departments")
        .insert(records);

      if (error) {
        setDepartmentSaving(false);
        alert("Imeshindwa kusajili washirika wapya: " + error.message);
        return;
      }
    }

    if (pastor && toRemove.length > 0) {
      const { error } = await supabase
        .from("member_departments")
        .delete()
        .eq("department_id", departmentId)
        .in("member_id", toRemove);

      if (error) {
        setDepartmentSaving(false);
        await loadData();
        alert("Imeshindwa kuondoa baadhi ya washirika: " + error.message);
        return;
      }
    }

    setDepartmentSaving(false);
    alert("Washirika wa idara " + selectedDepartment.name + " wamehifadhiwa.");
    setSelectedDepartment(null);
    setDepartmentMemberIds([]);
    setDepartmentSearch("");
    await loadData();
  }

  // MAHUDHURIO: KUHIFADHI PAMOJA NA SABABU ZA KUTOKUWEPO
  async function saveAllAttendance() {
    if (!pastor && !secretary) {
      alert("Huna ruhusa ya kuhifadhi mahudhurio.");
      return;
    }

    const members = (rows.members || []).filter(
      member => member.is_active === true
    );

    if (!members.length) {
      alert("Hakuna washirika hai.");
      return;
    }

    const missingReason = members.find(member => {
      if (attendanceChecks[member.id] === true) return false;
      const reason = attendanceReasons[member.id];
      if (!reason) return true;

      return (
        reason === "Sababu nyingine" &&
        !(attendanceNotes[member.id] || "").trim()
      );
    });

    if (missingReason) {
      const reason = attendanceReasons[missingReason.id];
      alert(
        reason === "Sababu nyingine"
          ? "Tafadhali andika maelezo ya sababu nyingine kwa " + missingReason.full_name + "."
          : "Tafadhali chagua sababu ya kutokuwepo kwa " + missingReason.full_name + "."
      );
      return;
    }

    const confirmed = window.confirm(
      "Unahifadhi mahudhurio ya washirika " +
      members.length +
      " kwa tarehe " +
      attendanceDate +
      " — " +
      attendanceType +
      "?"
    );

    if (!confirmed) return;

    setAttendanceSaving(true);

    const { data: existing, error: checkError } = await supabase
      .from("attendance")
      .select("id")
      .eq("service_date", attendanceDate)
      .eq("service_type", attendanceType);

    if (checkError) {
      setAttendanceSaving(false);
      alert("Hitilafu: " + checkError.message);
      return;
    }

    if (secretary && !pastor && (existing || []).length > 0) {
      setAttendanceSaving(false);
      alert(
        "Mahudhurio ya ibada hii tayari yamehifadhiwa. " +
        "Mchungaji ndiye anayeruhusiwa kufanya marekebisho."
      );
      return;
    }

    const records = members.map(member => {
      const attended = attendanceChecks[member.id] === true;
      return {
        member_id: member.id,
        service_date: attendanceDate,
        service_type: attendanceType,
        attended,
        absence_reason: attended
          ? null
          : (attendanceReasons[member.id] || null),
        absence_notes: attended
          ? null
          : (
              attendanceReasons[member.id] === "Sababu nyingine"
                ? (attendanceNotes[member.id] || "").trim() || null
                : null
            )
      };
    });

    let result;
    if (pastor) {
      result = await supabase
        .from("attendance")
        .upsert(records, {
          onConflict: "member_id,service_date,service_type"
        });
    } else {
      result = await supabase.from("attendance").insert(records);
    }

    setAttendanceSaving(false);

    if (result.error) {
      alert("Imeshindwa kuhifadhi mahudhurio: " + result.error.message);
      return;
    }

    // Zuia mfumo kurudisha tiki za mahudhurio yaliyohifadhiwa.
    attendanceSkipHydration.current = true;

    const clearedChecks = {};
    const clearedReasons = {};
    const clearedNotes = {};

    members.forEach(member => {
      clearedChecks[member.id] = false;
      clearedReasons[member.id] = "";
      clearedNotes[member.id] = "";
    });

    setAttendanceChecks(clearedChecks);
    setAttendanceReasons(clearedReasons);
    setAttendanceNotes(clearedNotes);

    alert("Mahudhurio na sababu za kutokuwepo zimehifadhiwa kikamilifu.");

    await loadData();
  }

  // SMS: WAPOKEAJI WENYE NAMBA ZA SIMU
  function getSmsEligibleMembers() {
    return (rows.members || [])
      .filter(member =>
        member.is_active === true &&
        member.phone &&
        String(member.phone).trim() !== ""
      )
      .sort((a, b) =>
        (a.full_name || "").localeCompare(b.full_name || "")
      );
  }

  function toggleSmsMember(memberId) {
    setSelectedSmsMembers(previous =>
      previous.includes(memberId)
        ? previous.filter(id => id !== memberId)
        : [...previous, memberId]
    );
  }

  function selectAllSmsMembers() {
    setSelectedSmsMembers(getSmsEligibleMembers().map(member => member.id));
  }

  function clearSmsSelection() {
    setSelectedSmsMembers([]);
  }

  // KUTUMA SMS
  async function sendSMS(e) {
    e.preventDefault();

    if (!pastor) {
      alert("Mchungaji pekee ndiye anayeruhusiwa kutuma SMS.");
      return;
    }

    const cleanMessage = message.trim();
    if (!cleanMessage) {
      alert("Tafadhali andika ujumbe wa SMS.");
      return;
    }

    const members = getSmsEligibleMembers().filter(member =>
      selectedSmsMembers.includes(member.id)
    );

    if (!members.length) {
      alert("Tafadhali chagua angalau mshirika mmoja.");
      return;
    }

    if (!window.confirm(
      "Unataka kutuma SMS kwa washirika " + members.length + " uliochagua?"
    )) return;

    setSmsBusy(true);
    let sent = 0;
    let failed = 0;
    const failedIds = [];

    for (const member of members) {
      let status = "failed";

      try {
        const { data, error } = await supabase.functions.invoke(
          "send-sms",
          {
            body: {
              phone: member.phone,
              message: cleanMessage
            }
          }
        );

        if (!error && data?.success === true) {
          status = normalizeSmsStatus(
            data?.status ||
            data?.message_status ||
            data?.delivery_status ||
            "sent"
          );
          if (status === "unknown") status = "sent";
          sent++;
        } else {
          failed++;
          failedIds.push(member.id);
          console.error("SMS imeshindwa kwa " + member.phone, error || data);
        }
      } catch (error) {
        failed++;
        failedIds.push(member.id);
        console.error("Hitilafu ya kutuma SMS:", error);
      }

      const { error: historyError } = await supabase
        .from("sms_history")
        .insert({
          phone: member.phone,
          message: cleanMessage,
          status
        });

      if (historyError) {
        console.error("Imeshindwa kuhifadhi historia ya SMS:", historyError);
      }
    }

    setSmsBusy(false);
    setSelectedSmsMembers(failedIds);

    if (failed === 0) setMessage("");

    alert(
      "SMS zilizopokelewa na mfumo wa kutuma: " + sent +
      "\nSMS zilizoshindwa kutumwa: " + failed +
      (failed > 0
        ? "\nWalioshindwa wamebaki wamechaguliwa ili ujaribu tena."
        : "\nHali ya Imetumwa haimaanishi kuwa SMS imefika kwenye simu.")
    );

    await loadData();
  }

  async function refreshSmsHistory() {
    setLoading(true);
    const { data, error } = await supabase
      .from("sms_history")
      .select("*")
      .order("sent_at", { ascending: false });
    setLoading(false);

    if (error) {
      alert("Imeshindwa kusasisha historia ya SMS: " + error.message);
      return;
    }

    setRows(previous => ({ ...previous, sms_history: data || [] }));
  }

  // FIELDS ZA FOMU
  function renderField(field) {
    const [key, label, type, options] = field;
    const value = draft[key] ?? "";

    if (type === "textarea") {
      return (
        <label key={key}>
          {label}
          <textarea
            value={value}
            required={key === "event_name" || key === "full_name"}
            onChange={e => updateField(key, e.target.value)}
          />
        </label>
      );
    }

    if (type === "select") {
      return (
        <label key={key}>
          {label}
          <select
            value={value}
            onChange={e => updateField(key, e.target.value)}
          >
            {options.map(option => (
              <option key={option} value={option}>
                {option === "true"
                  ? "Hai / Ndiyo"
                  : option === "false"
                    ? "Hapana / Haifanyi kazi"
                    : option}
              </option>
            ))}
          </select>
        </label>
      );
    }

    return (
      <label key={key}>
        {label}
        <input
          type={type}
          value={value}
          required={["full_name", "name", "event_name"].includes(key)}
          onChange={e => updateField(key, e.target.value)}
        />
      </label>
    );
  }

  // PDF
  function printNow(report) {
    try {
      if (!report || !Array.isArray(report.sections)) {
        alert("Taarifa za ripoti hazijakamilika.");
        return;
      }

      const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
        compress: true
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const left = 10;
      const right = 10;
      const usableWidth = pageWidth - left - right;

      const drawPageHeader = () => {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(13);
        doc.text("EAGT NYAKIGONGO", pageWidth / 2, 9, { align: "center" });
        doc.setFontSize(9);
        doc.text(pdfText(report.title), pageWidth / 2, 15, {
          align: "center",
          maxWidth: usableWidth
        });
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.text(pdfText(report.subtitle || ""), pageWidth / 2, 20, {
          align: "center",
          maxWidth: usableWidth
        });
      };

      drawPageHeader();
      doc.setFontSize(7);
      doc.text("Tarehe ya kutolewa: " + today, pageWidth - right, 25, {
        align: "right"
      });

      let currentY = 30;

      report.sections.forEach((section, sectionIndex) => {
        if (!section) return;

        const headers = (section.headers || []).map(pdfText);
        const originalRows = Array.isArray(section.rows) ? section.rows : [];
        const body = originalRows.length
          ? originalRows.map(row =>
              headers.map((_, index) => pdfText(row?.[index] ?? "—"))
            )
          : [["Hakuna taarifa zilizopatikana."]];

        if (!headers.length) return;

        if (currentY > pageHeight - 35) {
          doc.addPage();
          currentY = 27;
        }

        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);

        const titleLines = doc.splitTextToSize(
          pdfText(section.title || "RIPOTI"),
          usableWidth
        );

        doc.text(titleLines, pageWidth / 2, currentY + 3, { align: "center" });
        currentY += Math.max(8, titleLines.length * 4 + 3);

        autoTable(doc, {
          head: [headers],
          body,
          startY: currentY,
          theme: "grid",
          tableWidth: "auto",
          margin: { left, right, top: 27, bottom: 15 },
          styles: {
            font: "helvetica",
            fontSize: 7,
            cellPadding: 2,
            overflow: "linebreak",
            valign: "top",
            lineColor: [80, 80, 80],
            lineWidth: 0.15,
            textColor: [0, 0, 0]
          },
          headStyles: {
            fillColor: [230, 230, 230],
            textColor: [0, 0, 0],
            fontStyle: "bold",
            halign: "center",
            valign: "middle"
          },
          bodyStyles: { valign: "top" },
          alternateRowStyles: { fillColor: [248, 248, 248] },
          showHead: "everyPage",
          rowPageBreak: "avoid",
          pageBreak: "auto",
          horizontalPageBreak: false,
          didDrawPage: () => drawPageHeader()
        });

        currentY = doc.lastAutoTable.finalY + 10;
        if (sectionIndex < report.sections.length - 1) currentY += 2;
      });

      const pageCount = doc.internal.getNumberOfPages();

      for (let page = 1; page <= pageCount; page++) {
        doc.setPage(page);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.text("EAGT NYAKIGONGO", left, pageHeight - 7);
        doc.text(
          "Ukurasa " + page + " kati ya " + pageCount,
          pageWidth - right,
          pageHeight - 7,
          { align: "right" }
        );
      }

      const safeName = pdfText(report.title || "Ripoti")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

      doc.save(
        (safeName || "ripoti-eagt-nyakigongo") + "-" + today + ".pdf"
      );
    } catch (error) {
      console.error("PDF generation error:", error);
      alert(
        "PDF imeshindwa kutengenezwa. Tafadhali jaribu tena. " +
        (error?.message || "")
      );
    }
  }

  function makeSection(title, headers, reportRows) {
    return { title, headers, rows: reportRows };
  }

  function getMemberDepartmentReport() {
    const members = rows.members || [];
    const departments = rows.departments || [];
    const links = rows.member_departments || [];
    const reportRows = [];
    let number = 1;

    departments.forEach(department => {
      const assignedIds = links
        .filter(link => link.department_id === department.id)
        .map(link => link.member_id);

      const assignedMembers = members
        .filter(member => assignedIds.includes(member.id))
        .sort((a, b) =>
          (a.full_name || "").localeCompare(b.full_name || "")
        );

      if (!assignedMembers.length) {
        reportRows.push([
          department.name, "—", "Hakuna mshirika aliyesajiliwa", "—", "—"
        ]);
      } else {
        assignedMembers.forEach(member => {
          reportRows.push([
            department.name,
            number++,
            member.full_name || "—",
            member.member_number || "—",
            member.phone || "—"
          ]);
        });
      }
    });

    const assignedIds = new Set(links.map(link => link.member_id));
    const unassigned = members
      .filter(member => !assignedIds.has(member.id))
      .sort((a, b) =>
        (a.full_name || "").localeCompare(b.full_name || "")
      );

    unassigned.forEach(member => {
      reportRows.push([
        "HAJAPANGIWA IDARA",
        number++,
        member.full_name || "—",
        member.member_number || "—",
        member.phone || "—"
      ]);
    });

    return makeSection(
      "ORODHA YA WASHIRIKA KWA IDARA",
      ["Idara", "Na.", "Jina la mshirika", "Namba", "Simu"],
      reportRows
    );
  }

  function getSingleDepartmentReport(departmentId) {
    const department = (rows.departments || []).find(
      item => item.id === departmentId
    );
    if (!department) return null;

    const assignedIds = (rows.member_departments || [])
      .filter(link => link.department_id === departmentId)
      .map(link => link.member_id);

    const departmentMembers = (rows.members || [])
      .filter(member =>
        assignedIds.includes(member.id) && member.is_active === true
      )
      .sort((a, b) =>
        (a.full_name || "").localeCompare(b.full_name || "")
      );

    return makeSection(
      "WASHIRIKA WA IDARA: " + department.name.toUpperCase(),
      ["Na.", "Jina la mshirika", "Namba ya mshirika", "Simu"],
      departmentMembers.map((member, index) => [
        index + 1,
        member.full_name || "—",
        member.member_number || "—",
        member.phone || "—"
      ])
    );
  }

  function printSingleDepartmentPDF() {
    if (!selectedDepartmentReportId) {
      alert("Tafadhali chagua idara kwanza.");
      return;
    }

    const department = (rows.departments || []).find(
      item => item.id === selectedDepartmentReportId
    );
    const section = getSingleDepartmentReport(selectedDepartmentReportId);

    if (!department || !section) {
      alert("Idara haijapatikana.");
      return;
    }

    printNow({
      title: "ORODHA YA WASHIRIKA WA IDARA",
      subtitle: "Idara: " + department.name,
      sections: [section]
    });
  }

  function getVisitorsReport() {
    const visitors = [...(rows.visitors || [])].sort((a, b) =>
      (b.visit_date || "").localeCompare(a.visit_date || "")
    );

    return makeSection(
      "ORODHA YA WAGENI",
      ["Na.", "Jina kamili", "Simu", "Makazi", "Tarehe", "Maelezo"],
      visitors.map((visitor, index) => [
        index + 1,
        visitor.full_name || "—",
        visitor.phone || "—",
        visitor.residence || "—",
        visitor.visit_date || "—",
        visitor.notes || "—"
      ])
    );
  }

  // RIPOTI ZA MAHUDHURIO
  function getAttendanceReportSections() {
    const attendance = rows.attendance || [];
    const members = rows.members || [];

    const filtered = attendance.filter(item =>
      !reportDate || item.service_date === reportDate
    );

    const sessionsMap = new Map();

    filtered.forEach(item => {
      const key = item.service_date + "|" + item.service_type;

      if (!sessionsMap.has(key)) {
        sessionsMap.set(key, {
          date: item.service_date,
          type: item.service_type,
          present: 0,
          absent: 0,
          total: 0
        });
      }

      const session = sessionsMap.get(key);
      session.total++;
      if (item.attended === true) session.present++;
      else session.absent++;
    });

    const sessionRows = [...sessionsMap.values()]
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
      .map((session, index) => [
        index + 1,
        session.date,
        session.type,
        session.total,
        session.present,
        session.absent,
        session.total
          ? Math.round((session.present / session.total) * 100) + "%"
          : "0%"
      ]);

    // Hesabu mahudhurio ya kila mshirika katika rekodi zote.
    const memberAttendanceCounts = members.map(member => {
      const attendedCount = attendance.filter(item =>
        item.member_id === member.id &&
        item.attended === true &&
        item.service_date <= today
      ).length;

      return {
        member,
        attendedCount
      };
    });

    // Idadi kubwa zaidi ya mahudhurio ya mshirika yeyote.
    const maxAttendedCount = Math.max(
      0,
      ...memberAttendanceCounts.map(item => item.attendedCount)
    );

    const individualRows = memberAttendanceCounts
      .sort((a, b) =>
        (a.member.full_name || "").localeCompare(b.member.full_name || "")
      )
      .map((item, index) => {
        const percentage = maxAttendedCount
          ? (item.attendedCount / maxAttendedCount) * 100
          : 0;

        return [
          index + 1,
          item.member.full_name || "—",
          item.member.member_number || "—",
          item.attendedCount,
          maxAttendedCount,
          percentage.toFixed(1) + "%"
        ];
      });

    const absentRows = filtered
      .filter(item => item.attended !== true)
      .sort((a, b) =>
        (b.service_date || "").localeCompare(a.service_date || "")
      )
      .map((item, index) => {
        const member = members.find(m => m.id === item.member_id);
        return [
          index + 1,
          member?.full_name || "Mshirika",
          member?.member_number || "—",
          item.service_date || "—",
          item.service_type || "—",
          item.absence_reason || "Haijaainishwa",
          item.absence_notes || "—"
        ];
      });

    return [
      makeSection(
        "MUHTASARI WA MAHUDHURIO KWA IBADA",
        [
          "Na.", "Tarehe", "Aina ya ibada", "Walioandikishwa",
          "Waliohudhuria", "Hawakuhudhuria", "Asilimia"
        ],
        sessionRows
      ),
      makeSection(
        "MUHTASARI WA MAHUDHURIO KWA KILA MSHIRIKA",
        [
          "Na.", "Jina", "Namba", "Mahudhurio yake",
          "Mahudhurio ya juu zaidi", "Asilimia"
        ],
        individualRows
      ),
      makeSection(
        "ORODHA YA WASIOHUDHURIA NA SABABU ZAO",
        [
          "Na.", "Jina la mshirika", "Namba", "Tarehe",
          "Aina ya ibada", "Sababu ya kutokuwepo", "Maelezo"
        ],
        absentRows
      )
    ];
  }

  function getEventsReportSections() {
    const events = [...(rows.church_events || [])]
      .sort((a, b) =>
        (a.event_date || "").localeCompare(b.event_date || "")
      );

    const completed = events.filter(event => event.event_date < today);
    const upcoming = events.filter(event => event.event_date >= today);

    const convert = list => list.map((event, index) => [
      index + 1,
      event.event_name || "—",
      event.event_date || "—",
      event.description || "—"
    ]);

    return [
      makeSection(
        "MATUKIO YALIYOPITA",
        ["Na.", "Jina la tukio", "Tarehe", "Maelezo"],
        convert(completed)
      ),
      makeSection(
        "MATUKIO YANAYOKUJA",
        ["Na.", "Jina la tukio", "Tarehe", "Maelezo"],
        convert(upcoming)
      )
    ];
  }

  function printMembersPDF() {
    printNow({
      title: "RIPOTI YA WASHIRIKA",
      subtitle: "Washirika waliopangwa kwa idara na ambao hawajapangiwa idara",
      sections: [getMemberDepartmentReport()]
    });
  }

  function printVisitorsPDF() {
    printNow({
      title: "RIPOTI YA WAGENI",
      subtitle: "Orodha ya wageni wa EAGT NYAKIGONGO",
      sections: [getVisitorsReport()]
    });
  }

  function printAttendancePDF() {
    printNow({
      title: "RIPOTI YA MAHUDHURIO",
      subtitle: reportDate
        ? "Mahudhurio ya tarehe " + reportDate + " na muhtasari wa washirika"
        : "Muhtasari wa mahudhurio yote yaliyorekodiwa",
      sections: getAttendanceReportSections()
    });
  }

  function printEventsPDF() {
    printNow({
      title: "RIPOTI YA MATUKIO",
      subtitle: "Matukio yaliyopita na matukio yanayokuja",
      sections: getEventsReportSections()
    });
  }

  function printMasterPDF() {
    if (!pastor) {
      alert("Mchungaji pekee ndiye anayeruhusiwa kutoa ripoti kuu.");
      return;
    }

    printNow({
      title: "RIPOTI KUU YA KANISA",
      subtitle: "Ripoti ya washirika, wageni, mahudhurio na matukio",
      sections: [
        getMemberDepartmentReport(),
        getVisitorsReport(),
        ...getAttendanceReportSections(),
        ...getEventsReportSections()
      ]
    });
  }

  function printIndividualAttendance() {
    const member = (rows.members || []).find(
      item => item.id === selectedMemberId
    );

    if (!member) {
      alert("Tafadhali chagua mshirika kwanza.");
      return;
    }

    const attendance = (rows.attendance || [])
      .filter(item => item.member_id === member.id)
      .sort((a, b) =>
        (b.service_date || "").localeCompare(a.service_date || "")
      );

    // Jumla ya mahudhurio ya mshirika aliyehudhuria mara nyingi zaidi.
    const allMembers = rows.members || [];
    const allAttendance = rows.attendance || [];

    const attendanceCounts = allMembers.map(item => {
      return allAttendance.filter(record =>
        record.member_id === item.id &&
        record.attended === true &&
        record.service_date <= today
      ).length;
    });

    const maxAttendedCount = Math.max(0, ...attendanceCounts);

    const attendedCount = attendance.filter(
      item => item.attended === true
    ).length;

    const percentage = maxAttendedCount
      ? (attendedCount / maxAttendedCount) * 100
      : 0;

    const reportRows = attendance.map((item, index) => [
      index + 1,
      item.service_date || "—",
      item.service_type || "—",
      item.attended ? "Amehudhuria" : "Hakuhudhuria",
      item.attended ? "—" : (item.absence_reason || "Haijaainishwa"),
      item.attended ? "—" : (item.absence_notes || "—")
    ]);

    printNow({
      title: "TAARIFA BINAFSI YA MAHUDHURIO",
      subtitle:
        "Jina: " + member.full_name +
        " | Namba: " + (member.member_number || "—") +
        " | Amehudhuria: " + attendedCount +
        " kati ya " + maxAttendedCount +
        " | Asilimia: " + percentage.toFixed(1) + "%",
      sections: [
        makeSection(
          "MAHUDHURIO YA MSHIRIKA",
          [
            "Na.", "Tarehe", "Aina ya ibada", "Hali",
            "Sababu ya kutokuwepo", "Maelezo"
          ],
          reportRows
        )
      ]
    });
  }

  // UKURASA WA MAHUDHURIO
  function renderAttendancePage() {
    const members = (rows.members || [])
      .filter(member => member.is_active === true)
      .sort((a, b) =>
        (a.full_name || "").localeCompare(b.full_name || "")
      );

    const presentCount = members.filter(
      member => attendanceChecks[member.id] === true
    ).length;

    const absentCount = members.length - presentCount;

    const allSelected =
      members.length > 0 && presentCount === members.length;

    return (
      <div className="attendance-page">
        <h2>MAHUDHURIO YA WASHIRIKA</h2>

        <label>
          Tarehe ya ibada
          <input
            type="date"
            value={attendanceDate}
            onChange={e => setAttendanceDate(e.target.value)}
          />
        </label>

        <label>
          Aina ya ibada
          <select
            value={attendanceType}
            onChange={e => setAttendanceType(e.target.value)}
          >
            {serviceTypes.map(type => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>
        </label>

        <div className="stats">
          <article>
            Washirika wote
            <strong>{members.length}</strong>
          </article>
          <article>
            Waliohudhuria
            <strong>{presentCount}</strong>
          </article>
          <article>
            Wasiokuwepo
            <strong>{absentCount}</strong>
          </article>
        </div>

        <h3>WEKA TIKI KWA WALIOHUDHURIA</h3>
        <p>
          Weka tiki kwa aliyefika ibadani. Kwa ambaye hakufika,
          ondoa tiki kisha chagua sababu ya kutokuwepo.
        </p>

        <button
          type="button"
          onClick={selectAllAttendance}
          disabled={!members.length || attendanceSaving || allSelected}
          style={{
            width: "100%",
            minHeight: "48px",
            marginBottom: "12px",
            background: "#15803d",
            color: "#ffffff",
            fontWeight: "bold"
          }}
        >
          {allSelected ? "WOTE WAMECHAGULIWA" : "CHAGUA WOTE WALIOHUDHURIA"}
        </button>

        <div className="record-list">
          {members.map((member, index) => {
            const attended = attendanceChecks[member.id] === true;
            const reason = attendanceReasons[member.id] || "";

            return (
              <article
                key={member.id}
                className="record attendance-member"
                style={{ padding: "12px", marginBottom: "10px" }}
              >
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    cursor: "pointer"
                  }}
                >
                  <input
                    type="checkbox"
                    checked={attended}
                    onChange={e =>
                      updateAttendanceCheck(member.id, e.target.checked)
                    }
                    style={{
                      width: "24px",
                      height: "24px",
                      flexShrink: 0
                    }}
                  />

                  <strong>
                    {index + 1}. {member.full_name}
                    {member.member_number
                      ? " — " + member.member_number
                      : ""}
                  </strong>
                </label>

                {!attended && (
                  <div style={{ marginTop: "12px", marginLeft: "36px" }}>
                    <label>
                      Sababu ya kutokuwepo
                      <select
                        value={reason}
                        onChange={e => {
                          const value = e.target.value;
                          setAttendanceReasons(previous => ({
                            ...previous,
                            [member.id]: value
                          }));

                          if (value !== "Sababu nyingine") {
                            setAttendanceNotes(previous => ({
                              ...previous,
                              [member.id]: ""
                            }));
                          }
                        }}
                        required
                        style={{
                          display: "block",
                          width: "100%",
                          boxSizing: "border-box",
                          marginTop: "6px"
                        }}
                      >
                        <option value="">-- Chagua sababu --</option>
                        {absenceReasons.map(item => (
                          <option key={item} value={item}>{item}</option>
                        ))}
                      </select>
                    </label>

                    {reason === "Sababu nyingine" && (
                      <label style={{ display: "block", marginTop: "10px" }}>
                        Eleza sababu nyingine
                        <textarea
                          value={attendanceNotes[member.id] || ""}
                          onChange={e =>
                            setAttendanceNotes(previous => ({
                              ...previous,
                              [member.id]: e.target.value
                            }))
                          }
                          placeholder="Andika maelezo ya sababu..."
                          required
                          rows={3}
                          style={{
                            display: "block",
                            width: "100%",
                            boxSizing: "border-box",
                            marginTop: "6px"
                          }}
                        />
                      </label>
                    )}
                  </div>
                )}
              </article>
            );
          })}

          {!members.length && <p>Hakuna washirika hai waliopatikana.</p>}
        </div>

        {(pastor || secretary) && (
          <button
            type="button"
            onClick={saveAllAttendance}
            disabled={attendanceSaving || !members.length}
          >
            {attendanceSaving
              ? "INAHIFADHI..."
              : "HIFADHI MAHUDHURIO YOTE"}
          </button>
        )}
      </div>
    );
  }

  // UKURASA WA FOMU ZA TAARIFA
  function renderFormPage() {
    const config = configs[tab];
    const data = rows[config.table] || [];

    if (tab === "departments" && selectedDepartment) {
      const members = (rows.members || [])
        .filter(member =>
          member.is_active === true &&
          (member.full_name || "")
            .toLowerCase()
            .includes(departmentSearch.toLowerCase())
        )
        .sort((a, b) =>
          (a.full_name || "").localeCompare(b.full_name || "")
        );

      return (
        <div>
          <button
            type="button"
            onClick={() => {
              setSelectedDepartment(null);
              setDepartmentMemberIds([]);
              setDepartmentSearch("");
            }}
          >
            ← RUDI KWENYE IDARA
          </button>

          <h2>{selectedDepartment.name}</h2>
          <h3>SAJILI WASHIRIKA KWENYE IDARA HII</h3>

          <p>
            Chagua washirika unaotaka wawe wanachama wa idara hii.
            {secretary && !pastor
              ? " Katibu anaweza kuongeza washirika wapya tu."
              : " Mchungaji anaweza kuongeza au kuondoa washirika."}
          </p>

          <div className="stats">
            <article>
              Washirika waliochaguliwa
              <strong>{departmentMemberIds.length}</strong>
            </article>
            <article>
              Washirika wanaoonekana
              <strong>{members.length}</strong>
            </article>
          </div>

          <input
            type="text"
            placeholder="Tafuta mshirika kwa jina..."
            value={departmentSearch}
            onChange={e => setDepartmentSearch(e.target.value)}
          />

          <label
            className="record"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              padding: "12px",
              cursor: pastor ? "pointer" : "default"
            }}
          >
            <input
              type="checkbox"
              checked={
                members.length > 0 &&
                members.every(member =>
                  departmentMemberIds.includes(member.id)
                )
              }
              onChange={() => toggleAllDepartmentMembers(members)}
              disabled={secretary && !pastor}
            />
            <strong>CHAGUA WOTE WALIOONYESHWA</strong>
          </label>

          <div className="record-list">
            {members.map((member, index) => {
              const alreadyAssigned = departmentMemberIds.includes(member.id);

              return (
                <label
                  key={member.id}
                  className="record"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    padding: "12px",
                    cursor: "pointer"
                  }}
                >
                  <input
                    type="checkbox"
                    checked={alreadyAssigned}
                    onChange={() => toggleDepartmentMember(member.id)}
                    disabled={secretary && !pastor && alreadyAssigned}
                    style={{
                      width: "22px",
                      height: "22px",
                      flexShrink: 0
                    }}
                  />
                  <span>
                    {index + 1}. {member.full_name}
                    {member.member_number ? " — " + member.member_number : ""}
                    {alreadyAssigned && secretary && !pastor
                      ? " (Tayari yupo)"
                      : ""}
                  </span>
                </label>
              );
            })}

            {!members.length && <p>Hakuna washirika hai waliopatikana.</p>}
          </div>

          <button
            type="button"
            onClick={saveDepartmentMembers}
            disabled={departmentSaving}
          >
            {departmentSaving
              ? "INAHIFADHI..."
              : "HIFADHI WASHIRIKA WALIOCHAGULIWA"}
          </button>
        </div>
      );
    }

    const filtered = data.filter(row => {
      if (tab === "members") {
        if (memberStatusFilter === "active" && row.is_active !== true) {
          return false;
        }
        if (memberStatusFilter === "inactive" && row.is_active !== false) {
          return false;
        }
      }

      return JSON.stringify(row).toLowerCase().includes(search.toLowerCase());
    });

    const allMembers = rows.members || [];
    const activeMembers = allMembers.filter(m => m.is_active === true);
    const inactiveMembers = allMembers.filter(m => m.is_active === false);

    return (
      <>
        <h2>{config.title}</h2>

        {tab === "members" && (
          <section
            style={{
              margin: "12px 0 18px",
              padding: "12px",
              borderRadius: "10px",
              background: "#f1f5f9"
            }}
          >
            <h3 style={{ marginTop: 0 }}>CHAGUA ORODHA YA WASHIRIKA</h3>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: "8px"
              }}
            >
              <button
                type="button"
                onClick={() => setMemberStatusFilter("active")}
                style={{
                  minWidth: 0,
                  padding: "12px 5px",
                  background: memberStatusFilter === "active" ? "#15803d" : "#ffffff",
                  color: memberStatusFilter === "active" ? "#ffffff" : "#166534",
                  border: "1px solid #15803d",
                  fontWeight: "bold"
                }}
              >
                WALIO HAI<br />({activeMembers.length})
              </button>

              <button
                type="button"
                onClick={() => setMemberStatusFilter("inactive")}
                style={{
                  minWidth: 0,
                  padding: "12px 5px",
                  background: memberStatusFilter === "inactive" ? "#b91c1c" : "#ffffff",
                  color: memberStatusFilter === "inactive" ? "#ffffff" : "#991b1b",
                  border: "1px solid #b91c1c",
                  fontWeight: "bold"
                }}
              >
                WALIOZIMWA<br />({inactiveMembers.length})
              </button>

              <button
                type="button"
                onClick={() => setMemberStatusFilter("all")}
                style={{
                  minWidth: 0,
                  padding: "12px 5px",
                  background: memberStatusFilter === "all" ? "#1d4ed8" : "#ffffff",
                  color: memberStatusFilter === "all" ? "#ffffff" : "#1e40af",
                  border: "1px solid #1d4ed8",
                  fontWeight: "bold"
                }}
              >
                WOTE<br />({allMembers.length})
              </button>
            </div>

            <p style={{ marginBottom: 0 }}>
              {memberStatusFilter === "active"
                ? "Unaangalia washirika walio hai."
                : memberStatusFilter === "inactive"
                  ? "Unaangalia washirika waliozimwa. Taarifa zao bado zimehifadhiwa."
                  : "Unaangalia washirika wote: walio hai na waliozimwa."}
            </p>
          </section>
        )}

        <input
          placeholder="Tafuta taarifa..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />

        {(pastor || secretary) && !editing && (
          <button type="button" onClick={startNew}>+ Ongeza taarifa</button>
        )}

        {Object.keys(draft).length > 0 && (
          <form onSubmit={saveRecord} className="record-form">
            <h3>{editing ? "Hariri taarifa" : "Taarifa mpya"}</h3>

            {config.fields.map(field => renderField(field))}

            <button disabled={loading}>
              {loading ? "Inahifadhi..." : "HIFADHI"}
            </button>

            <button
              type="button"
              onClick={() => {
                setDraft({});
                setEditing(null);
              }}
            >
              GHAIRI
            </button>
          </form>
        )}

        {loading && <p>Inapakia...</p>}

        <div className="record-list">
          {filtered.map(row => (
            <article className="record" key={row.id}>
              {tab === "departments" ? (
                <>
                  <h3>{row.name}</h3>
                  <p>{row.description || "Hakuna maelezo."}</p>
                  <p>Hali: {row.is_active ? "Hai" : "Haifanyi kazi"}</p>

                  {(pastor || secretary) && (
                    <button
                      type="button"
                      onClick={() => openDepartmentMembers(row)}
                    >
                      FUNGUA NA SAJILI WASHIRIKA
                    </button>
                  )}

                  <p>
                    Washirika waliosajiliwa:{" "}
                    {(rows.member_departments || []).filter(
                      item => item.department_id === row.id
                    ).length}
                  </p>
                </>
              ) : (
                config.fields.map(([key, label]) => (
                  <p key={key}>
                    <strong>{label}:</strong>{" "}
                    {key === "is_active"
                      ? (row[key] ? "Hai" : "Haifanyi kazi")
                      : String(row[key] ?? "—")}
                  </p>
                ))
              )}

              {pastor && tab === "members" && row.is_active === false && (
                <div className="actions">
                  <p style={{ color: "#b91c1c", fontWeight: "bold" }}>
                    MSHIRIKA AMEZIMWA
                  </p>
                  <button
                    type="button"
                    onClick={() => restoreMember(row.id)}
                    disabled={loading}
                    style={{ background: "#15803d", color: "#ffffff" }}
                  >
                    REJESHA MSHIRIKA
                  </button>
                </div>
              )}

              {pastor && !(tab === "members" && row.is_active === false) && (
                <div className="actions">
                  <button type="button" onClick={() => startEdit(row)}>
                    Hariri
                  </button>
                  <button type="button" onClick={() => deleteRecord(row.id)}>
                    {tab === "members" || tab === "departments" ? "Zima" : "Futa"}
                  </button>
                </div>
              )}
            </article>
          ))}

          {!filtered.length && <p>Hakuna taarifa zilizopatikana.</p>}
        </div>
      </>
    );
  }

  // DASHBOARD
  function renderDashboard() {
    const events = (rows.church_events || [])
      .filter(event => event.event_date >= today)
      .sort((a, b) => a.event_date.localeCompare(b.event_date));

    const activeMembers = (rows.members || []).filter(
      member => member.is_active === true
    );
    const inactiveMembers = (rows.members || []).filter(
      member => member.is_active === false
    );

    return (
      <>
        <h2>Muhtasari wa kanisa</h2>

        <div className="stats">
          <article>
            Washirika wote
            <strong>{(rows.members || []).length}</strong>
          </article>
          <article>
            Washirika hai
            <strong>{activeMembers.length}</strong>
          </article>
          <article>
            Washirika waliozimwa
            <strong>{inactiveMembers.length}</strong>
          </article>
          <article>
            Wageni
            <strong>{(rows.visitors || []).length}</strong>
          </article>
          <article>
            Idara
            <strong>{(rows.departments || []).length}</strong>
          </article>
          <article>
            Mahudhurio
            <strong>{(rows.attendance || []).length}</strong>
          </article>
          <article>
            Matukio
            <strong>{(rows.church_events || []).length}</strong>
          </article>
        </div>

        <h3>Matukio yajayo</h3>

        {events.map(event => (
          <article className="record" key={event.id}>
            <strong>{event.event_name}</strong>
            <p>{event.event_date}</p>
            <p>{event.description}</p>
          </article>
        ))}

        {!events.length && <p>Hakuna matukio yajayo yaliyosajiliwa.</p>}
      </>
    );
  }

  // UKURASA WA SMS
  function renderSMSPage() {
    const eligibleMembers = getSmsEligibleMembers();

    const visibleMembers = eligibleMembers.filter(member => {
      const name = (member.full_name || "").toLowerCase();
      const phone = String(member.phone || "");
      const term = smsSearch.trim().toLowerCase();
      return name.includes(term) || phone.includes(term);
    });

    const selectedCount = eligibleMembers.filter(member =>
      selectedSmsMembers.includes(member.id)
    ).length;

    const allSelected =
      eligibleMembers.length > 0 &&
      selectedCount === eligibleMembers.length;

    const smsHistory = rows.sms_history || [];

    const deliveredCount = smsHistory.filter(
      sms => normalizeSmsStatus(sms.status) === "delivered"
    ).length;
    const sentCount = smsHistory.filter(
      sms => normalizeSmsStatus(sms.status) === "sent"
    ).length;
    const failedCount = smsHistory.filter(
      sms => normalizeSmsStatus(sms.status) === "failed"
    ).length;
    const unknownCount = smsHistory.filter(
      sms => normalizeSmsStatus(sms.status) === "unknown"
    ).length;

    return (
      <>
        <h2>Ujumbe wa SMS</h2>

        {pastor ? (
          <form onSubmit={sendSMS}>
            <h3>1. CHAGUA WAPOKEAJI</h3>

            <div className="stats">
              <article>
                Washirika wenye simu
                <strong>{eligibleMembers.length}</strong>
              </article>
              <article>
                Waliochaguliwa
                <strong>{selectedCount}</strong>
              </article>
            </div>

            <p>
              Weka tiki kwa mshirika mmoja au zaidi. Unaweza pia kuchagua washirika wote.
            </p>

            <input
              type="text"
              value={smsSearch}
              onChange={e => setSmsSearch(e.target.value)}
              placeholder="Tafuta kwa jina au namba ya simu..."
            />

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "10px",
                margin: "12px 0"
              }}
            >
              <button
                type="button"
                onClick={selectAllSmsMembers}
                disabled={smsBusy || eligibleMembers.length === 0}
              >
                CHAGUA WOTE
              </button>
              <button
                type="button"
                onClick={clearSmsSelection}
                disabled={smsBusy || selectedCount === 0}
              >
                ONDOA UCHAGUZI
              </button>
            </div>

            <label
              className="record"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                padding: "12px",
                cursor: "pointer"
              }}
            >
              <input
                type="checkbox"
                checked={allSelected}
                onChange={() => {
                  if (allSelected) clearSmsSelection();
                  else selectAllSmsMembers();
                }}
                disabled={smsBusy || eligibleMembers.length === 0}
                style={{ width: "22px", height: "22px", flexShrink: 0 }}
              />
              <strong>CHAGUA WASHIRIKA WOTE</strong>
            </label>

            <div className="record-list">
              {visibleMembers.map((member, index) => (
                <label
                  key={member.id}
                  className="record"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    padding: "12px",
                    cursor: "pointer"
                  }}
                >
                  <input
                    type="checkbox"
                    checked={selectedSmsMembers.includes(member.id)}
                    onChange={() => toggleSmsMember(member.id)}
                    disabled={smsBusy}
                    style={{ width: "23px", height: "23px", flexShrink: 0 }}
                  />
                  <span>
                    <strong>
                      {index + 1}. {member.full_name || "Bila jina"}
                    </strong>
                    <br />
                    <small>{member.phone}</small>
                  </span>
                </label>
              ))}

              {!visibleMembers.length && (
                <p>Hakuna mshirika aliyepatikana kwa utafutaji huo.</p>
              )}
            </div>

            <h3>2. ANDIKA UJUMBE</h3>

            <textarea
              value={message}
              onChange={e => setMessage(e.target.value)}
              placeholder="Andika ujumbe wako hapa..."
              required
              rows={5}
              disabled={smsBusy}
              style={{
                width: "100%",
                boxSizing: "border-box",
                minHeight: "120px"
              }}
            />

            <p>
              SMS zitatumwa kwa washirika <strong>{selectedCount}</strong> uliochagua.
            </p>

            <button
              type="submit"
              disabled={smsBusy || selectedCount === 0 || !message.trim()}
              style={{ width: "100%", minHeight: "50px", fontSize: "16px" }}
            >
              {smsBusy
                ? "INATUMA SMS, SUBIRI..."
                : "TUMA SMS KWA WACHAGULIWA (" + selectedCount + ")"}
            </button>
          </form>
        ) : (
          <p>Mchungaji pekee ndiye anayeruhusiwa kutuma SMS.</p>
        )}

        <h3>MUHTASARI WA HALI ZA SMS</h3>

        <div className="stats">
          <article>
            Zilizofika
            <strong style={{ color: "#15803d" }}>{deliveredCount}</strong>
          </article>
          <article>
            Zimetumwa, hazijathibitishwa
            <strong style={{ color: "#b45309" }}>{sentCount}</strong>
          </article>
          <article>
            Zimeshindwa
            <strong style={{ color: "#b91c1c" }}>{failedCount}</strong>
          </article>
          <article>
            Haijulikani
            <strong>{unknownCount}</strong>
          </article>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "10px"
          }}
        >
          <h3>HISTORIA YA SMS</h3>
          <button
            type="button"
            onClick={refreshSmsHistory}
            disabled={loading}
          >
            {loading ? "INASASISHA..." : "SASISHA HISTORIA"}
          </button>
        </div>

        <p>
          Kumbuka: hali ya “Imetumwa” inamaanisha mfumo umepokea uthibitisho
          wa kutuma. Haithibitishi kuwa SMS imefika kwenye simu ya mpokeaji.
          Uthibitisho wa kufika hutegemea Delivery Report.
        </p>

        {smsHistory.map(sms => (
          <article className="record" key={sms.id}>
            <p><strong>Simu:</strong> {sms.phone}</p>
            <p><strong>Ujumbe:</strong> {sms.message}</p>
            <p>
              <strong>Hali:</strong>{" "}
              <span
                style={{
                  color: getSmsStatusColor(sms.status),
                  fontWeight: "bold"
                }}
              >
                {getSmsStatusLabel(sms.status)}
              </span>
            </p>
            <small>
              {sms.sent_at
                ? new Date(sms.sent_at).toLocaleString("sw-TZ")
                : ""}
            </small>
          </article>
        ))}

        {!smsHistory.length && <p>Bado hakuna historia ya SMS.</p>}
      </>
    );
  }

  // RIPOTI
  function renderReports() {
    const members = rows.members || [];
    const visitors = rows.visitors || [];
    const attendance = rows.attendance || [];
    const events = rows.church_events || [];

    const filteredAttendance = attendance.filter(item =>
      !reportDate || item.service_date === reportDate
    );

    return (
      <div className="reports">
        <h2>RIPOTI ZA KANISA</h2>

        <div className="stats">
          <article>
            Washirika
            <strong>{members.length}</strong>
          </article>
          <article>
            Washirika hai
            <strong>{members.filter(m => m.is_active === true).length}</strong>
          </article>
          <article>
            Washirika waliozimwa
            <strong>{members.filter(m => m.is_active === false).length}</strong>
          </article>
          <article>
            Wageni
            <strong>{visitors.length}</strong>
          </article>
          <article>
            Waliohudhuria
            <strong>
              {filteredAttendance.filter(a => a.attended === true).length}
            </strong>
          </article>
          <article>
            Matukio
            <strong>{events.length}</strong>
          </article>
        </div>

        <h3>RIPOTI ZA PDF</h3>
        <p>Chagua ripoti unayotaka kuitoa kama PDF.</p>

        <button type="button" onClick={printMembersPDF}>
          PAKUA PDF 1: WASHIRIKA KWA IDARA
        </button>

        <h3>PDF YA KILA IDARA KIVYAKE</h3>
        <p>
          Chagua idara unayotaka kutoa orodha ya washirika wake.
          Ripoti hii itakuwa ya idara moja tu kwa kila PDF.
        </p>

        <label>
          Chagua idara
          <select
            value={selectedDepartmentReportId}
            onChange={e => setSelectedDepartmentReportId(e.target.value)}
          >
            <option value="">-- Chagua idara --</option>
            {(rows.departments || [])
              .filter(department => department.is_active === true)
              .sort((a, b) => (a.name || "").localeCompare(b.name || ""))
              .map(department => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
          </select>
        </label>

        <button
          type="button"
          onClick={printSingleDepartmentPDF}
          disabled={!selectedDepartmentReportId}
        >
          PAKUA PDF YA IDARA
        </button>

        <button type="button" onClick={printVisitorsPDF}>
          PAKUA PDF 2: ORODHA YA WAGENI
        </button>

        <label>
          Chagua tarehe ya mahudhurio (acha wazi kwa ripoti yote)
          <input
            type="date"
            value={reportDate}
            onChange={e => setReportDate(e.target.value)}
          />
        </label>

        <button type="button" onClick={printAttendancePDF}>
          PAKUA PDF 3: RIPOTI YA MAHUDHURIO NA SABABU
        </button>

        <button type="button" onClick={printEventsPDF}>
          PAKUA PDF 4: RIPOTI YA MATUKIO
        </button>

        {pastor && (
          <>
            <h3>RIPOTI KUU YA MCHUNGAJI</h3>
            <p>Ripoti hii ina washirika, wageni, mahudhurio na matukio.</p>
            <button type="button" onClick={printMasterPDF}>
              PAKUA PDF KUU YA KANISA
            </button>
          </>
        )}

        <hr />

        <h3>PDF YA MAHUDHURIO YA MSHIRIKA MMOJA</h3>

        <label>
          Chagua mshirika
          <select
            value={selectedMemberId}
            onChange={e => setSelectedMemberId(e.target.value)}
          >
            <option value="">-- Chagua mshirika --</option>
            {members
              .filter(member => member.is_active === true)
              .sort((a, b) =>
                (a.full_name || "").localeCompare(b.full_name || "")
              )
              .map(member => (
                <option key={member.id} value={member.id}>
                  {member.full_name}
                  {member.member_number ? " - " + member.member_number : ""}
                </option>
              ))}
          </select>
        </label>

        <button type="button" onClick={printIndividualAttendance}>
          PAKUA PDF YA MAHUDHURIO YAKE
        </button>

        <h3>Muhtasari wa mahudhurio</h3>

        {filteredAttendance.map(item => {
          const member = members.find(m => m.id === item.member_id);
          return (
            <article className="record" key={item.id}>
              <p>
                <strong>{member?.full_name || "Mshirika"}</strong>
                {" — "}
                {item.service_date}
                {" — "}
                {item.service_type}
              </p>
              <p>
                {item.attended ? "Amehudhuria" : "Hakuhudhuria"}
              </p>
              {!item.attended && (
                <p>
                  <strong>Sababu:</strong>{" "}
                  {item.absence_reason || "Haijaainishwa"}
                  {item.absence_notes
                    ? " — " + item.absence_notes
                    : ""}
                </p>
              )}
            </article>
          );
        })}
      </div>
    );
  }

  // UKURASA WA KUINGIA
  if (!user) {
    return (
      <main className="login">
        <h1>EAGT NYAKIGONGO</h1>
        <h2>MFUMO WA USIMAMIZI WA KANISA</h2>

        <form onSubmit={login}>
          <input
            type="email"
            placeholder="Barua pepe"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
            style={{
              display: "block",
              width: "100%",
              minHeight: "55px",
              boxSizing: "border-box",
              fontSize: "18px",
              padding: "12px",
              marginBottom: "15px"
            }}
          />

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "stretch",
              gap: "10px",
              width: "100%"
            }}
          >
            <input
              type={showPassword ? "text" : "password"}
              placeholder="Andika nenosiri hapa"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              style={{
                display: "block",
                width: "100%",
                minWidth: "100%",
                minHeight: "58px",
                boxSizing: "border-box",
                fontSize: "18px",
                padding: "14px",
                margin: "0"
              }}
            />

            <button
              type="button"
              onClick={() => setShowPassword(value => !value)}
              style={{ width: "100%", minHeight: "48px", fontSize: "16px" }}
            >
              {showPassword ? "FICHA PASSWORD" : "ONYESHA PASSWORD"}
            </button>
          </div>

          <button
            type="submit"
            style={{
              width: "100%",
              minHeight: "52px",
              fontSize: "18px",
              marginTop: "15px"
            }}
          >
            INGIA
          </button>
        </form>
      </main>
    );
  }

  if (!profile) return <p>Inapakia taarifa za mtumiaji...</p>;

  // MWONEKANO MKUU
  return (
    <main className="app">
      <header>
        <h1>EAGT NYAKIGONGO</h1>
        <p>MFUMO WA USIMAMIZI WA KANISA</p>
        <p>{profile.full_name} — {profile.role}</p>

        <button
          type="button"
          onClick={() => {
            setShowPasswordPanel(value => !value);
            setNewPassword("");
            setShowNewPassword(false);
          }}
        >
          {showPasswordPanel ? "FUNGA BADILI PASSWORD" : "BADILI PASSWORD"}
        </button>

        <button type="button" onClick={logout}>TOKA</button>
      </header>

      {showPasswordPanel && (
        <section className="record-form">
          <h2>BADILI PASSWORD</h2>
          <p>
            Weka nenosiri jipya la akaunti yako. Nenosiri lazima liwe
            na angalau herufi au namba 6.
          </p>

          <form onSubmit={changePassword}>
            <label>
              Nenosiri jipya
              <input
                type={showNewPassword ? "text" : "password"}
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                minLength={6}
                required
                autoComplete="new-password"
                placeholder="Andika nenosiri jipya"
                style={{
                  display: "block",
                  width: "100%",
                  minHeight: "55px",
                  boxSizing: "border-box",
                  fontSize: "18px",
                  padding: "12px"
                }}
              />
            </label>

            <button
              type="button"
              onClick={() => setShowNewPassword(value => !value)}
            >
              {showNewPassword ? "FICHA PASSWORD" : "ONYESHA PASSWORD"}
            </button>

            <button type="submit" disabled={passwordBusy}>
              {passwordBusy ? "INABADILI..." : "HIFADHI PASSWORD MPYA"}
            </button>

            <button
              type="button"
              onClick={() => {
                setShowPasswordPanel(false);
                setNewPassword("");
                setShowNewPassword(false);
              }}
              disabled={passwordBusy}
            >
              GHAIRI
            </button>
          </form>
        </section>
      )}

      <nav>
        {pages.map(([id, name]) => (
          <button
            key={id}
            className={tab === id ? "selected" : ""}
            onClick={() => {
              setTab(id);
              setDraft({});
              setEditing(null);
              setSearch("");
              setSelectedDepartment(null);
              setDepartmentMemberIds([]);
              setDepartmentSearch("");
            }}
          >
            {name}
          </button>
        ))}
      </nav>

      <section>
        {tab === "dashboard" && renderDashboard()}
        {tab === "attendance" && renderAttendancePage()}
        {configs[tab] && renderFormPage()}
        {tab === "sms" && renderSMSPage()}
        {tab === "reports" && renderReports()}
        {loading && <p>Inapakia taarifa...</p>}
      </section>

      <footer>
        EAGT NYAKIGONGO © {new Date().getFullYear()}
      </footer>
    </main>
  );
}