-- Run once as schema owner AFTER a DBA creates a dedicated basqo_runtime login.
grant usage on schema basqo to basqo_runtime;
grant select,insert,update,delete on all tables in schema basqo to basqo_runtime;
revoke update,delete on basqo.audit from basqo_runtime;
grant usage,select on all sequences in schema basqo to basqo_runtime;
