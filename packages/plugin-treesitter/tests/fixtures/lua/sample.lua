local M = {}
limit = 10

function globalFn(a, b)
  local inner = function() end
  local function hidden() end
  self.handler = function() end
  cache[a] = function() end
end
local function localFn()
  function nested() end
end
function M.f(a) end
function M:g(a) end
function M.sub.h() end
M.assigned = function(x) end
M.sub.assigned2 = function() end
M["static"] = function() end
M[name] = function() end
M[1] = function() end
M[name].field = function() end
assignedGlobal = function() end
local assignedLocal = function() end
local T = { inline = function() end, nested = { deep = function() end }, ["keyed"] = function() end, [computed] = function() end }
M.opts = { on_attach = function() end }
setup({ callback = function() end })
M.value, M.other = 2, function() end
if x then function cond() end end
return { exported = function() end }
