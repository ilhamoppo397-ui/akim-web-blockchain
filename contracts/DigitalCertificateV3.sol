// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

contract DigitalCertificate {
    address public owner;
    // Calon pemilik baru. Baru berlaku setelah ia sendiri menerima.
    address public pendingOwner;

    struct Cert {
        string certificateId;
        string recipientName;
        string certificateType;
        string issuer;
        uint256 issuedAt;
        bytes32 certificateHash;
        bool revoked;
        bool exists;
    }

    mapping(string => Cert) private certificates;

    // Data satu sertifikat untuk penerbitan massal
    struct Input {
        string certificateId;
        string recipientName;
        string certificateType;
        string issuer;
        bytes32 certificateHash;
    }

    // Batas per transaksi supaya biaya gas tidak melebihi batas blok
    uint256 public constant BATCH_LIMIT = 50;

    event CertificateIssued(
        string indexed certificateId,
        string recipientName,
        string certificateType,
        uint256 issuedAt
    );

    event CertificateRevoked(
        string indexed certificateId,
        uint256 revokedAt
    );

    event OwnershipTransferStarted(address indexed previousOwner, address indexed newOwner);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event OwnershipTransferCancelled(address indexed owner, address indexed cancelled);

    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner can call");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    function getOwner() public view returns (address) {
        return owner;
    }

    // Pindah pemilik dua langkah: pemilik lama menunjuk, pemilik baru menerima.
    // Kalau alamat tujuan salah ketik, tidak terjadi apa-apa karena tidak ada yang bisa menerima.
    function transferOwnership(address _newOwner) external onlyOwner {
        require(_newOwner != address(0), "New owner is zero address");
        require(_newOwner != owner, "Already the owner");
        pendingOwner = _newOwner;
        emit OwnershipTransferStarted(owner, _newOwner);
    }

    function acceptOwnership() external {
        require(msg.sender == pendingOwner, "Only pending owner can accept");
        address previous = owner;
        owner = msg.sender;
        pendingOwner = address(0);
        emit OwnershipTransferred(previous, msg.sender);
    }

    function cancelOwnershipTransfer() external onlyOwner {
        require(pendingOwner != address(0), "No transfer pending");
        emit OwnershipTransferCancelled(owner, pendingOwner);
        pendingOwner = address(0);
    }

    function issueCertificate(
        string memory _certificateId,
        string memory _recipientName,
        string memory _certificateType,
        string memory _issuer,
        bytes32 _certificateHash
    ) public onlyOwner {
        _issue(_certificateId, _recipientName, _certificateType, _issuer, _certificateHash);
    }

    // Banyak sertifikat dalam satu transaksi. Kalau satu gagal, semuanya batal.
    function issueBatch(Input[] calldata _items) external onlyOwner {
        require(_items.length > 0 && _items.length <= BATCH_LIMIT, "Invalid batch size");
        for (uint256 i = 0; i < _items.length; i++) {
            Input calldata item = _items[i];
            _issue(item.certificateId, item.recipientName, item.certificateType, item.issuer, item.certificateHash);
        }
    }

    function _issue(
        string memory _certificateId,
        string memory _recipientName,
        string memory _certificateType,
        string memory _issuer,
        bytes32 _certificateHash
    ) private {
        require(!certificates[_certificateId].exists, "Certificate already exists");

        certificates[_certificateId] = Cert({
            certificateId: _certificateId,
            recipientName: _recipientName,
            certificateType: _certificateType,
            issuer: _issuer,
            issuedAt: block.timestamp,
            certificateHash: _certificateHash,
            revoked: false,
            exists: true
        });

        emit CertificateIssued(_certificateId, _recipientName, _certificateType, block.timestamp);
    }

    function revokeCertificate(string memory _certificateId) public onlyOwner {
        require(certificates[_certificateId].exists, "Certificate not found");
        require(!certificates[_certificateId].revoked, "Already revoked");

        certificates[_certificateId].revoked = true;

        emit CertificateRevoked(_certificateId, block.timestamp);
    }

    function verifyCertificate(string memory _certificateId) public view returns (Cert memory) {
        return certificates[_certificateId];
    }
}