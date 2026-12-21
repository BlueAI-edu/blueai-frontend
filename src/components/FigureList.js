import React from 'react';
import DiagramRenderer from './DiagramRenderer';

/**
 * Every figure on a question or part, in order, each with its caption
 * (so "Use Figure 2" in the text points at something). Pass the list from
 * getFigures() / getPartFigures() in src/lib/figures.js.
 *
 * onRemove(index), if given, shows a Remove button on each figure (builder).
 */
const FigureList = ({ figures, className = '', onRemove, removeLabel = 'Remove' }) => {
  if (!figures || figures.length === 0) return null;
  return (
    <div className={`space-y-3 ${className}`}>
      {figures.map((figure, i) => (
        <figure key={i} className="m-0">
          {onRemove && (
            <div className="flex justify-end mb-1">
              <button type="button" onClick={() => onRemove(i)} className="text-xs text-red-600 hover:text-red-800 hover:underline">
                {removeLabel}{figures.length > 1 && figure.caption ? ` ${figure.caption}` : ''}
              </button>
            </div>
          )}
          <DiagramRenderer diagram={figure} />
          {figure.type === 'image' && figure.caption && (
            <figcaption className="text-xs text-gray-600 mt-1">{figure.caption}</figcaption>
          )}
        </figure>
      ))}
    </div>
  );
};

export default FigureList;
