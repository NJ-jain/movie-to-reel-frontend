// src/components/VideoUploader.js
import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import JSZip from 'jszip';

const VideoUploader = () => {
  const [file, setFile] = useState(null);
  const [parts, setParts] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isDownloading, setIsDownloading] = useState(false);
  const [processingStatus, setProcessingStatus] = useState(null);
  const videoRefs = useRef({});
  const eventSourceRef = useRef(null);

  useEffect(() => {
    // Cleanup function to close SSE connection
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
    };
  }, []);

  const handleUpload = async () => {
    if (!file) return;
    if (file.length !== 0) setParts([])
    setFile(null);
    setIsLoading(true);
    setUploadProgress(0);
    setProcessingStatus(null);
    const formData = new FormData();
    formData.append('video', file);

    try {
      // Close any existing SSE connection
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }

      // Set up SSE connection
      eventSourceRef.current = new EventSource('http://localhost:5000/api/video/progress');

      eventSourceRef.current.onmessage = (event) => {
        const data = JSON.parse(event.data);

        switch (data.type) {
          case 'start':
            setProcessingStatus({
              message: `Starting processing of ${data.totalParts} parts...`,
              currentPart: 0,
              totalParts: data.totalParts,
              percent: 0
            });
            break;
          case 'processing':
            setProcessingStatus({
              message: data.message,
              currentPart: data.currentPart,
              totalParts: data.totalParts,
              percent: 0
            });
            break;
          case 'progress':
            setProcessingStatus(prev => ({
              ...prev,
              percent: data.percent
            }));
            break;
          case 'complete':
            setProcessingStatus(prev => ({
              ...prev,
              message: data.message,
              percent: 100
            }));
            break;
          case 'finished':
            setParts(data.parts);
            eventSourceRef.current.close();
            break;
          case 'error':
            alert(`Error: ${data.message}`);
            eventSourceRef.current.close();
            break;
        }
      };

      const res = await axios.post('http://localhost:5000/api/video/upload', formData, {
        headers: {
          'Origin': 'http://localhost:5000'
        },
        onUploadProgress: (progressEvent) => {
          const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setUploadProgress(progress);
        }
      });
    } catch (error) {
      console.error('Upload failed:', error);
      alert('Upload failed. Please try again.');
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
    } finally {
      setIsLoading(false);
    }
  };

  const downloadAllVideos = async () => {
    if (parts.length === 0) return;

    setIsDownloading(true);
    try {
      const zip = new JSZip();

      const downloadPromises = parts.map(async (part, index) => {
        const response = await fetch(`http://localhost:5000${part}`);
        const blob = await response.blob();
        zip.file(`part${index + 1}.mp4`, blob);
      });

      await Promise.all(downloadPromises);

      const content = await zip.generateAsync({ type: "blob" });
      const url = window.URL.createObjectURL(content);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'video_segments.zip';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Download failed:', error);
      alert('Failed to download videos. Please try again.');
    } finally {
      setIsDownloading(false);
    }
  };

  const VideoItem = ({ index }) => {
    const videoUrl = `http://localhost:5000${parts[index]}`;
    const videoRef = useRef(null);

    useEffect(() => {
      videoRefs.current[index] = videoRef.current;
      return () => {
        delete videoRefs.current[index];
      };
    }, [index]);

    return (
      <div className="p-2 sm:p-3 md:p-4">
        <div className="bg-white rounded-xl shadow-lg hover:shadow-xl transition-shadow duration-300 p-4 sm:p-5 h-full">
          <h4 className="text-lg font-semibold mb-3 text-gray-800">Part {index + 1}</h4>
          <div className="w-full overflow-hidden rounded-lg aspect-[9/16]">
            <video
              ref={videoRef}
              controls
              width="100%"
              height="100%"
              src={videoUrl}
              className="w-full h-full "
              preload="metadata"
              loading="lazy"
            />
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50 py-6 sm:py-8 md:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-2xl shadow-lg p-6 sm:p-8 mb-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-6">Video Upload</h2>
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
              <div className="flex-grow w-full">
                {/* <label className="block text-sm font-medium text-gray-700 mb-2">
                  Choose Video File
                </label> */}
                <input
                  type="file"
                  accept="video/*,.mkv"
                  onChange={(e) => setFile(e.target.files[0])}
                  className="block w-full text-sm text-gray-500
                    file:mr-4 file:py-3 file:px-6
                    file:rounded-lg file:border-0
                    file:text-sm file:font-semibold
                    file:bg-blue-50 file:text-blue-700
                    hover:file:bg-blue-100
                    transition-colors duration-200"
                />
              </div>
              <button
                onClick={handleUpload}
                disabled={!file || isLoading}
                className={`w-full sm:w-auto px-6 py-3 rounded-lg text-white font-semibold
                  transition-all duration-200 transform hover:scale-105
                  ${isLoading || !file ? 'bg-gray-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'}`}
              >
                {isLoading ? (
                  <div className="flex items-center justify-center gap-2">
                    <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span>Uploading... {uploadProgress}%</span>
                  </div>
                ) : 'Upload Video'}
              </button>
            </div>
          </div>
        </div>

        {processingStatus && (
          <div className="mb-8 bg-white rounded-xl shadow-lg p-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
              <span className="font-semibold text-gray-800">{processingStatus.message}</span>
              <span className="text-sm text-gray-600 bg-gray-100 px-3 py-1 rounded-full">
                Part {processingStatus.currentPart} of {processingStatus.totalParts}
              </span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-3">
              <div
                className="bg-blue-600 h-3 rounded-full transition-all duration-300"
                style={{ width: `${processingStatus.percent}%` }}
              ></div>
            </div>
          </div>
        )}

        {parts.length > 0 && (
          <div className="bg-white rounded-2xl shadow-lg p-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
              <h3 className="text-2xl font-bold text-gray-900">Processed Videos</h3>
              <button
                onClick={downloadAllVideos}
                disabled={isDownloading}
                className={`w-full sm:w-auto px-6 py-3 rounded-lg text-white font-semibold
                  transition-all duration-200 transform hover:scale-105
                  ${isDownloading ? 'bg-gray-400 cursor-not-allowed' : 'bg-green-600 hover:bg-green-700'}`}
              >
                {isDownloading ? (
                  <div className="flex items-center justify-center gap-2">
                    <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span>Downloading...</span>
                  </div>
                ) : 'Download All Videos'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 max-h-[70vh] overflow-y-auto p-2">
              {parts.map((_, index) => (
                <VideoItem key={index} index={index} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default VideoUploader;
