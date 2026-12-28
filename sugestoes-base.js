'use strict';
const LabSugestoes = {
  el(tag, attributes = {}, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) {
      if (name === 'text') node.textContent = value;
      else if (value != null) node.setAttribute(name, value);
    }
    node.append(...children.filter(child => child != null));
    return node;
  },
};
