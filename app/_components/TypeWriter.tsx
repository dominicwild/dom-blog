"use client"

import React, {useState, useEffect} from 'react';

interface TypeWriterProps {
    children: string;
    delay?: number;
    className?: string;
    textClassName?: string;
    hideEndCursor?: boolean;
}

const TypeWriter: React.FC<TypeWriterProps> = ({
                                                   children,
                                                   delay = 100,
                                                   className = "",
                                                   textClassName = "",
                                                   hideEndCursor = false
                                               }) => {
    const [currentIndex, setCurrentIndex] = useState(0);
    const text = children;
    const displayText = text.slice(0, currentIndex);
    const finished = currentIndex >= text.length;

    useEffect(() => {
        if (currentIndex < text.length) {
            const timeout = setTimeout(() => {
                setCurrentIndex(prev => prev + 1);
            }, delay);

            return () => clearTimeout(timeout);
        }
    }, [currentIndex, delay, text]);

    const showCursor = !finished || !hideEndCursor;

    return (
        <span className={`relative inline-grid ${className}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className={`invisible col-start-1 row-start-1 ${textClassName}`}>{text}</span>
      <span aria-hidden="true" className={`col-start-1 row-start-1 ${textClassName}`}>
        {displayText}
          <span className={showCursor ? 'cursor-blink' : 'opacity-0'}>
              |
          </span>
      </span>
    </span>
    );
};

export default TypeWriter;
