import { accountPermission, accountActions, accountReads, validPermissions, WRITE } from "@/lib/mcp/oauth/permissions";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

// Explicit catalogue, shared by the in-app and HTTP test transports. No
// permission is derived from these hints. Unknown tools default to writes.
export const salesReadTools = new Set([
  "check_approval_status", "find_broker", "find_solicitor", "get_automation_state",
  "get_billing", "get_buyer_history", "get_chain_assessment", "get_chain_checkins", "get_chain_status",
  "get_chain_workspace", "get_checkpoints", "get_client_care", "get_connection_info", "get_correspondence",
  "get_documents", "get_email_activity", "get_enquiries", "get_evidence_log", "get_handover", "get_notifications",
  "get_pending_emails", "get_pipeline_overview", "get_portal_engagement", "get_recent_updates", "get_referral", "get_reporting",
  "get_sale_activity", "get_sale_contacts", "get_sale_details", "get_sale_milestones",
  "get_sale_tasks", "get_sticky_notes", "get_work_queue", "list_client_agencies", "list_pending_approvals",
  "list_sales", "prepare_email", "search_help", "search_inbound_correspondence", "search_sales",
]);

// Each preview can persist a pending human approval, so it is a write.
export const salesApprovalTools = new Set([
  "preview_amend_referral_fee", "preview_amend_sale_details", "preview_amend_sale_price", "preview_amend_share_of_freehold",
  "preview_assign_broker", "preview_assign_file", "preview_assign_solicitor", "preview_chain_resolution",
  "preview_change_exchange_plan", "preview_change_status", "preview_checkpoint", "preview_confirm_completion", "preview_confirm_exchange",
  "preview_contact_change", "preview_create_sale", "preview_email", "preview_enquiry_chase",
  "preview_manage_sale_activity", "preview_resolve_email_suggestion",
  "preview_grow_chain", "preview_invite_chain_neighbour", "preview_invite_to_portal", "preview_manage_booking",
  "preview_manage_chain_structure", "preview_manage_client_care", "preview_manage_pending_email", "preview_manage_sticky_note", "preview_milestone_confirmation", "preview_read_document", "preview_record_handover", "preview_replace_buyer", "preview_retain_position", "preview_reverse_milestone",
  "preview_reply_to_exchange_fee", "preview_set_not_required", "preview_undo_milestone",
]);

export const salesActionTools = new Set([
  "add_sale_note", "amend_referral_fee", "amend_sale_details", "amend_sale_price",
  "amend_share_of_freehold", "amend_task", "assign_broker", "assign_file",
  "assign_solicitor", "change_exchange_plan", "change_status", "complete_task", "confirm_chain_ready",
  "confirm_chain_resolution", "confirm_completion", "confirm_exchange", "confirm_milestone",
  "confirm_retain_position", "create_sale", "create_task", "grow_chain",
  "invite_chain_neighbour", "invite_to_portal", "log_chain_update", "manage_booking",
  "manage_sale_activity", "resolve_email_suggestion",
  "manage_chain_structure", "manage_chase", "manage_checkpoint", "manage_client_care", "manage_contact",
  "manage_enquiry", "manage_pending_email", "manage_sticky_note", "manage_task", "mark_chain_chased", "mark_chain_complete",
  "read_document", "record_handover", "replace_buyer", "reply_to_exchange_fee", "reschedule_task", "reverse_milestone", "save_chain_intel", "send_email",
  "send_enquiry_chase", "set_chain_progress", "set_chain_solicitor", "set_not_required",
  "snooze_task", "undo_milestone",
]);

export const readTools = new Set([...salesReadTools, "get_import_steps", ...Object.keys(accountReads)]);
export const actionTools = new Set([...salesActionTools, "import_existing_sale", ...Object.keys(accountActions)]);
export const approvalTools = new Set([...salesApprovalTools, "preview_import_existing_sale", ...Object.keys(accountActions).map(name => "preview_" + name)]);

const localChanges = new Set([
  "add_sale_note", "amend_task", "complete_task", "create_task", "manage_sticky_note", "reschedule_task", "snooze_task", "change_sale_draft",
]);

export function toolHints(name: string) {
  const readOnlyHint = readTools.has(name);
  const proposal = approvalTools.has(name);
  return {
    readOnlyHint,
    destructiveHint: !(readOnlyHint || proposal || name === "add_sale_note" || name === "create_task"),
    idempotentHint: readOnlyHint,
    openWorldHint: !(readOnlyHint || proposal || localChanges.has(name)),
  };
}

export class ProfessionalMcpServer extends McpServer {
  constructor(info: ConstructorParameters<typeof McpServer>[0], options: ConstructorParameters<typeof McpServer>[1],
    private readonly scopes: string[] = []) {
    super(info, options);
  }

  override registerTool: McpServer["registerTool"] = (name, config, callback) => {
    const tool = super.registerTool(name, { ...config, annotations: toolHints(name) }, callback);
    // The SDK excludes disabled tools from both listing and direct calls.
    const required = accountPermission(name);
    if (!validPermissions(this.scopes) || (required && !this.scopes.includes(required)) ||
        (!readTools.has(name) && !this.scopes.includes(WRITE))) tool.disable();
    return tool;
  };
}
