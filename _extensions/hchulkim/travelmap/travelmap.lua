-- {{< travelmap data="trips.csv" ... >}}
-- Emits a placeholder <div>; travelmap.js draws the map in the browser.
-- Every keyword argument is passed to the JS as an option (see README.md).

local function escape_attr(s)
  return (s:gsub("&", "&amp;"):gsub('"', "&quot;"):gsub("<", "&lt;"):gsub(">", "&gt;"))
end

return {
  ["travelmap"] = function(args, kwargs, meta)
    if not quarto.doc.is_format("html:js") then
      return pandoc.Null()
    end

    quarto.doc.add_html_dependency({
      name = "travelmap",
      version = "0.1.0",
      scripts = { { path = "travelmap.js", afterBody = true } },
      stylesheets = { "travelmap.css" }
    })

    local opts = {}
    for k, v in pairs(kwargs) do
      opts[k] = pandoc.utils.stringify(v)
    end
    if opts.data == nil or opts.data == "" then
      return pandoc.RawBlock("html",
        '<div class="travelmap-error">travelmap: missing data="file.csv"</div>')
    end

    return pandoc.RawBlock("html",
      '<div class="travelmap" data-options="' .. escape_attr(quarto.json.encode(opts)) .. '"></div>')
  end
}
