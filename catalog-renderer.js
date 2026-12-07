(function(){
  "use strict";
  function escapeHtml(value){
    return String(value===null||value===undefined?"—":value)
      .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
      .replace(/"/g,"&quot;").replace(/'/g,"&#39;");
  }
  function displayValue(value){
    if(value===null||value===undefined||value==="")return "—";
    if(Array.isArray(value))return value.join(", ");
    if(typeof value==="object")return JSON.stringify(value);
    return String(value);
  }
  document.querySelectorAll("[data-catalog-root]").forEach(function(root){
    const status=root.querySelector("[data-catalog-state]");
    const count=root.querySelector("[data-catalog-count]");
    const filter=root.querySelector("[data-catalog-filter]");
    const head=root.querySelector("thead");
    const body=root.querySelector("tbody");
    let catalog=null;
    function render(){
      if(!catalog)return;
      const query=(filter?filter.value:"").trim().toLocaleLowerCase("pt-BR");
      const rows=catalog.records.filter(function(record){
        return !query || catalog.columns.some(function(column){
          return displayValue(record[column.key]).toLocaleLowerCase("pt-BR").includes(query);
        });
      });
      if(count)count.textContent=rows.length+" / "+catalog.records.length+" registros";
      body.innerHTML=rows.map(function(record){
        return "<tr>"+catalog.columns.map(function(column){
          return '<td data-label="'+escapeHtml(column.label)+'">'+escapeHtml(displayValue(record[column.key]))+"</td>";
        }).join("")+"</tr>";
      }).join("");
      if(rows.length){
        status.textContent="";
        status.className="catalog-state";
      }else if(query){
        status.textContent="Nenhuma linha corresponde ao filtro.";
        status.className="catalog-state catalog-empty";
      }else{
        status.textContent=catalog.empty_message||"Estrutura pronta. Os dados desta seção ainda não foram catalogados.";
        status.className="catalog-state catalog-empty";
      }
    }
    fetch(root.dataset.catalogSource)
      .then(function(response){if(!response.ok)throw new Error("HTTP "+response.status);return response.json();})
      .then(function(data){
        catalog=data;
        head.innerHTML="<tr>"+catalog.columns.map(function(column){return '<th scope="col">'+escapeHtml(column.label)+"</th>";}).join("")+"</tr>";
        render();
        if(filter)filter.addEventListener("input",render);
      })
      .catch(function(error){
        status.textContent="Não foi possível carregar o JSON desta seção. Confira o caminho do arquivo e recarregue o site.";
        status.className="catalog-state catalog-error";
        if(count)count.textContent="JSON indisponível";
        console.error("Falha no catálogo:",error);
      });
  });
})();